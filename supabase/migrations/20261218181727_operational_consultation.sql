-- Phase 7G. Operational cabin authority and restricted documentation.
create table ocais_private.consultations (
  appointment_id uuid primary key references public.appointments(id),
  hospital_id uuid not null,
  assignment_id uuid not null,
  doctor_id uuid not null references public.doctors(id),
  treating_staff uuid not null references public.staff_accounts(id),
  started_at timestamptz not null,
  started_by uuid not null references public.staff_accounts(id),
  finished_at timestamptz,
  finished_by uuid references public.staff_accounts(id),
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id),
  check ((finished_at is null)=(finished_by is null)),
  check (finished_at>=started_at)
);
create unique index one_consultation_per_cabin on ocais_private.consultations(hospital_id,doctor_id)
  where finished_at is null;

create sequence ocais_private.queue_return_order;
create table ocais_private.queue_marks (
  appointment_id uuid primary key references public.appointments(id),
  called_at timestamptz,
  missed boolean not null default false,
  held boolean not null default false,
  first_held_at timestamptz,
  return_order bigint,
  check (not held or first_held_at is not null),
  check (not missed or called_at is null)
);

create table ocais_private.queue_revisions (
  assignment_id uuid primary key references ocais_private.staff_assignments(id),
  revision bigint not null
);

create table ocais_private.consultation_notes (
  appointment_id uuid not null references ocais_private.consultations(appointment_id),
  revision integer not null check (revision>0),
  author uuid not null references public.staff_accounts(id),
  recorded_at timestamptz not null default clock_timestamp(),
  body text not null check (length(body) between 1 and 2000),
  correction_reason text check (length(correction_reason) between 1 and 250),
  primary key(appointment_id,revision),
  check ((revision=1)=(correction_reason is null))
);

create table ocais_private.consultation_followups (
  appointment_id uuid primary key references ocais_private.consultations(appointment_id),
  recommended_on date not null,
  recommended_by uuid not null references public.staff_accounts(id),
  recommended_at timestamptz not null default clock_timestamp()
);

create table ocais_private.consultation_commands (
  hospital_id uuid not null references public.hospitals(id),
  actor uuid not null references public.staff_accounts(id),
  assignment_id uuid references ocais_private.staff_assignments(id),
  role text not null,
  request_id uuid not null,
  fingerprint bytea not null,
  result jsonb not null,
  primary key(hospital_id,actor,role,request_id)
);

alter table ocais_private.staff_restrictions
  add column deferred boolean not null default false,
  add column queued_at timestamptz,
  add column duration_minutes integer check (duration_minutes between 1 and 480),
  add check (not deferred or (kind='break' and starts_at='infinity' and ends_at is null and queued_at is not null));

do $$
declare name text;
begin
  foreach name in array array['consultations','queue_marks','queue_revisions','consultation_notes',
    'consultation_followups','consultation_commands'] loop
    execute format('alter table ocais_private.%I enable row level security',name);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',name);
  end loop;
end $$;
revoke all on sequence ocais_private.queue_return_order from public,anon,authenticated,service_role;

-- Only consultation evidence can authorize new changes to the legacy appointment projection.
create function ocais_private.consultation_projection_valid(p_old public.appointments,p_new public.appointments)
returns boolean language sql stable set search_path='' as $$
  select (to_jsonb(p_old)-array['state','updated_at','consultation_start_time','consultation_end_time','actual_duration_minutes'])
    is not distinct from (to_jsonb(p_new)-array['state','updated_at','consultation_start_time','consultation_end_time','actual_duration_minutes'])
    and exists (select from ocais_private.consultations c where c.appointment_id=p_new.id
      and c.hospital_id=p_new.hospital_id and c.doctor_id=p_new.doctor_id
      and p_new.consultation_start_time=c.started_at
      and ((p_old.state in ('BOOKED','CHECKED_IN') and p_new.state='IN_CONSULT' and c.finished_at is null
        and p_new.consultation_end_time is null and p_new.actual_duration_minutes is null)
        or (p_old.state='IN_CONSULT' and p_new.state='COMPLETED' and p_new.consultation_end_time=c.finished_at
          and p_new.actual_duration_minutes=floor(extract(epoch from (c.finished_at-c.started_at))/60)::integer)))
$$;

-- Subtract the union of admission-break intervals. Overlapping pauses never add time twice.
create function ocais_private.consultation_grace(p_hospital uuid,p_assignment uuid,p_called timestamptz,p_at timestamptz)
returns interval language sql stable set search_path='' as $$
  select case when p_called is not null then interval '5 minutes'-(p_at-p_called)+coalesce((
    select sum(upper(span)-lower(span))
    from unnest((select range_agg(tstzrange(s.begins,s.ends))
      from (
        select greatest(coalesce(r.queued_at,r.starts_at),r.created_at,p_called) as begins,least(r.ends_at,r.ended_at,p_at) as ends
        from ocais_private.staff_restrictions r where r.hospital_id=p_hospital and r.kind='break'
          and (r.assignment_id is null or r.assignment_id=p_assignment)
      ) s where s.begins<s.ends)) as breaks(span)
  ),interval '0') end
$$;

create function ocais_private.consultation_queue_rows(p_hospital uuid,p_doctor uuid,p_assignment uuid,p_day date,p_at timestamptz)
returns table (id uuid,token integer,state text,arrived_at timestamptz,started_at timestamptz,finished_at timestamptz,
  note_status text, return_order bigint, grace_seconds integer, first_held_at timestamptz)
language sql stable set search_path='' as $$
  select a.id,a.token_number,
    case when a.state='IN_CONSULT' then 'consulting'
      when a.state='COMPLETED' then 'completed'
      when r.disruption_at is not null then 'disrupted'
      when m.held then 'held'
      when m.missed or m.called_at is not null and g.remaining<=interval '0' then 'missed'
      when m.called_at is not null then 'called'
      else 'waiting' end,
    v.arrived_at,c.started_at,c.finished_at,
    case when c.appointment_id is null then null when n.revision is null then 'pending' else 'documented' end,
    m.return_order, case when m.called_at is not null then greatest(0,ceil(extract(epoch from g.remaining)))::integer end,
    m.first_held_at
  from public.appointments a
  left join ocais_private.booking_reservations r on r.id=a.booking_reservation_id
  left join ocais_private.queue_marks m on m.appointment_id=a.id
  left join ocais_private.desk_arrivals v on v.appointment_id=a.id
  left join ocais_private.consultations c on c.appointment_id=a.id
  left join lateral (select revision from ocais_private.consultation_notes where appointment_id=a.id order by revision desc limit 1) n on true
  cross join lateral (select ocais_private.consultation_grace(p_hospital,p_assignment,m.called_at,p_at) as remaining) g
  where a.hospital_id=p_hospital and a.doctor_id=p_doctor and a.deleted_at is null
    and (a.slot_date=p_day or a.state='IN_CONSULT')
    and a.state in ('BOOKED','CHECKED_IN','IN_CONSULT','COMPLETED')
    and (r.id is null or r.state='confirmed')
$$;

create function ocais_private.consultation_staff_context(p_actor text)
returns jsonb language sql stable set search_path='' as $$
  select proof.ctx||jsonb_build_object('grantId',g.id)
  from (select ocais_private.phase7c_context(p_actor,false) as ctx) proof
  join public.app_sessions s on s.token_hash=p_actor and s.portal='hospital'
  join ocais_private.staff_session_contexts k on k.native_id=s.auth_session_id
  join public.staff_role_grants g on g.id=k.grant_id and g.hospital_id=(proof.ctx->>'hospitalId')::uuid
    and g.role::text=proof.ctx->>'role' and g.revoked_at is null and g.approval_audit_id is not null
  where proof.ctx->>'kind'='staff' and ocais_private.branch_live(g.hospital_id)
$$;

create function public.phase7g_queue(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  op text:=p_input->>'action';
  ctx jsonb;
  actor uuid;
  actor_role text;
  hospital uuid;
  doctor uuid;
  assignment uuid;
  treating_staff uuid;
  scope_assignment uuid;
  local_day date;
  now_at timestamptz;
  request uuid;
  fingerprint bytea;
  prior ocais_private.consultation_commands;
  current_visit ocais_private.consultations;
  revision bigint;
  candidate uuid;
  target uuid;
  target_state text;
  held_at timestamptz;
  admission_paused boolean;
  restriction ocais_private.staff_restrictions;
  restriction_kind text;
  minutes integer;
  deferred boolean;
  note ocais_private.consultation_notes;
  note_body text;
  correction text;
  followup date;
  result jsonb;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or op is null or length(p_input::text)>16000 then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  ctx:=ocais_private.consultation_staff_context(p_actor);
  if ctx is null then return null; end if;
  actor:=(ctx->>'actorId')::uuid;
  actor_role:=ctx->>'role';
  hospital:=(ctx->>'hospitalId')::uuid;
  if actor_role not in ('doctor','receptionist','admin') then return null; end if;

  if op='doctors' then
    return jsonb_build_object('doctors',coalesce((
      select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) order by d.name,d.id)
      from ocais_private.phase7d_doctors() d where d.hospital_id=hospital
        and (actor_role<>'doctor' or d.id=(ctx->>'doctorId')::uuid)
    ),'[]'::jsonb));
  end if;

  doctor:=(p_input->>'doctorId')::uuid;
  select d.assignment_id,m.staff_id into assignment,treating_staff
  from ocais_private.phase7d_doctors() d join ocais_private.staff_assignments a on a.id=d.assignment_id
  join public.staff_memberships m on m.id=a.membership_id
  where d.hospital_id=hospital and d.id=doctor
    and (actor_role<>'doctor' or a.grant_id=(ctx->>'grantId')::uuid);
  if doctor is not null and assignment is null or actor_role='doctor' and
    (assignment is null or ctx->>'doctorId' is distinct from doctor::text or treating_staff<>actor) then return null; end if;
  if assignment is null and op not in ('read','reconcile') and
    (op not in ('start_break','end_break','set_booking_stop') or p_input->'hospitalWide' is distinct from 'true'::jsonb)
  then return null; end if;
  if actor_role='admin' and op not in ('read','reconcile','start_break','end_break','set_booking_stop') then return null; end if;
  if actor_role<>'doctor' and op in ('note_read','note_save','followup') then return null; end if;

  now_at:=clock_timestamp();
  select (now_at at time zone h.timezone)::date into local_day from public.hospitals h
    where h.id=hospital and h.deleted_at is null;
  if local_day is null then return null; end if;
  if op='reconcile' then
    select c.result into result from ocais_private.consultation_commands c
      where c.hospital_id=hospital and c.actor=actor and c.assignment_id is not distinct from assignment
        and c.role=actor_role and c.request_id=(p_input->>'request')::uuid;
    return coalesce(result,jsonb_build_object('state','unconfirmed'));
  end if;
  select * into current_visit from ocais_private.consultations c
    where c.hospital_id=hospital and c.doctor_id=doctor and c.finished_at is null;
  select coalesce((select q.revision from ocais_private.queue_revisions q where q.assignment_id=assignment),0) into revision;
  select q.id into candidate from ocais_private.consultation_queue_rows(hospital,doctor,assignment,local_day,now_at) q
    where q.state in ('waiting','called') order by (q.state='called') desc,q.return_order nulls last,q.token,q.id limit 1;
  select exists(select from ocais_private.staff_restrictions r where r.hospital_id=hospital and r.kind='break'
    and (r.assignment_id is null or r.assignment_id=assignment) and r.active
    and (r.deferred or r.starts_at<=now_at and (r.ends_at is null or now_at<r.ends_at))) into admission_paused;

  if op='read' then
    return jsonb_build_object('revision',revision,'asOf',now_at,'current',current_visit.appointment_id,
      'next',case when not admission_paused then candidate end,'admissionPaused',admission_paused,
      'rows',coalesce((select jsonb_agg(to_jsonb(q)-'return_order' order by q.token,q.id)
        from ocais_private.consultation_queue_rows(hospital,doctor,assignment,local_day,now_at) q
        where actor_role<>'admin' or q.note_status is not null),'[]'::jsonb),
      'restrictions',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'version',r.version,
          'hospitalWide',r.assignment_id is null,'deferred',r.deferred,'endsAt',r.ends_at) order by r.created_at,r.id)
        from ocais_private.staff_restrictions r where r.hospital_id=hospital and r.active
          and (r.assignment_id is null or r.assignment_id=assignment)
          and (r.deferred or r.starts_at<=now_at) and (r.ends_at is null or r.ends_at>now_at)), '[]'::jsonb));
  end if;

  target:=(p_input->>'visitId')::uuid;
  if op in ('note_read','note_save','followup') then
    if not exists(select from ocais_private.consultations c join public.appointments a on a.id=c.appointment_id
      where c.appointment_id=target and c.hospital_id=hospital and c.assignment_id=assignment
        and c.treating_staff=actor and a.deleted_at is null
        and not exists(select from ocais_private.patient_recovery_cases x where x.patient_id=a.patient_id and x.holds))
    then return null; end if;
    select * into note from ocais_private.consultation_notes n where n.appointment_id=target
      order by n.revision desc limit 1;
    if op='note_read' then
      return jsonb_build_object('revision',coalesce(note.revision,0),'body',note.body,'recordedAt',note.recorded_at,
        'followupOn',(select recommended_on from ocais_private.consultation_followups f where f.appointment_id=target));
    end if;
  end if;

  request:=(p_input->>'request')::uuid;
  if request is null then return null; end if;
  fingerprint:=extensions.digest(p_input::text,'sha256');
  select * into prior from ocais_private.consultation_commands c
    where c.hospital_id=hospital and c.actor=actor and c.assignment_id is not distinct from assignment and c.role=actor_role and c.request_id=request;
  if found then
    if prior.fingerprint=fingerprint then return prior.result; end if;
    return null;
  end if;

  if op in ('start_break','end_break','set_booking_stop') then
    if jsonb_typeof(p_input->'hospitalWide') is distinct from 'boolean' then return null; end if;
    if (p_input->>'hospitalWide')::boolean then
      if actor_role='doctor' then return null; end if;
    else scope_assignment:=assignment;
    end if;
    restriction_kind:=case when op='set_booking_stop' then 'booking_stop' else 'break' end;
    select * into restriction from ocais_private.staff_restrictions r
      where r.hospital_id=hospital and r.assignment_id is not distinct from scope_assignment and r.kind=restriction_kind
        and r.active and (r.ends_at is null or r.ends_at>now_at)
        and (r.deferred or r.starts_at<=now_at)
      order by r.created_at desc,r.id limit 1;
    if op='set_booking_stop' and jsonb_typeof(p_input->'stopped') is distinct from 'boolean' then return null; end if;
    if op='end_break' or op='set_booking_stop' and p_input->'stopped'='false'::jsonb then
      if restriction.id is null or restriction.id is distinct from (p_input->>'restrictionId')::uuid
        or restriction.version is distinct from (p_input->>'version')::integer then return null; end if;
      update ocais_private.staff_restrictions r set active=false,ended_at=now_at,ended_by=ctx->>'key',version=r.version+1
        where r.id=restriction.id;
      result:=jsonb_build_object('state','ended','id',restriction.id);
    else
      if restriction.id is not null then return null; end if;
      minutes:=(p_input->>'minutes')::integer;
      if minutes not between 1 and 480 or op='set_booking_stop' and minutes is not null then return null; end if;
      deferred:=op='start_break' and p_input->'afterConsultation' is not distinct from 'true'::jsonb
        and exists(select from ocais_private.consultations c where c.hospital_id=hospital
          and (scope_assignment is null or c.assignment_id=scope_assignment) and c.finished_at is null);
      insert into ocais_private.staff_restrictions(hospital_id,assignment_id,kind,reason,starts_at,ends_at,
        created_by,deferred,queued_at,duration_minutes)
      values(hospital,scope_assignment,restriction_kind,'Operational restriction',
        case when deferred then 'infinity'::timestamptz else now_at end,
        case when not deferred then now_at+make_interval(mins=>minutes) end,
        ctx->>'key',deferred,case when deferred then now_at end,minutes) returning * into restriction;
      result:=jsonb_build_object('state',case when deferred then 'deferred' else 'started' end,'id',restriction.id);
    end if;
  elsif op='note_save' then
    if (p_input->>'noteRevision')::integer is distinct from coalesce(note.revision,0) then return null; end if;
    note_body:=nullif(btrim(p_input->>'body'),'');
    correction:=nullif(btrim(p_input->>'reason'),'');
    if note_body is null or length(note_body)>2000 or length(correction)>250
      or (note.revision is null) is distinct from (correction is null) then return null; end if;
    insert into ocais_private.consultation_notes(appointment_id,revision,author,body,correction_reason)
      values(target,coalesce(note.revision,0)+1,actor,note_body,correction) returning * into note;
    result:=jsonb_build_object('state','documented','id',target,'noteRevision',note.revision);
  elsif op='followup' then
    followup:=(p_input->>'recommendedOn')::date;
    if followup is null or followup<=local_day or followup>local_day+365
      or exists(select from ocais_private.consultation_followups f where f.appointment_id=target) then return null; end if;
    insert into ocais_private.consultation_followups(appointment_id,recommended_on,recommended_by)
      values(target,followup,actor);
    result:=jsonb_build_object('state','recommended','id',target,'recommendedOn',followup);
  elsif op in ('entry','finish','arrival','call','mark_missed','recall','hold','unhold') then
    select q.state,q.first_held_at into target_state,held_at
    from ocais_private.consultation_queue_rows(hospital,doctor,assignment,local_day,now_at) q where q.id=target;
    if op='arrival' then
      if target_state is null or target_state not in ('waiting','called','missed','held')
        or p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
      result:=ocais_private.desk_arrive(target,hospital,actor,'manual');
      if result is null then return null; end if;
    else
      if not (p_input ? 'expectedCurrent') or (p_input->>'expectedCurrent')::uuid is distinct from current_visit.appointment_id
        or (p_input->>'revision')::bigint is distinct from revision then return null; end if;
      if op in ('call','entry') and (admission_paused or candidate is null or candidate is distinct from target
        or current_visit.appointment_id is null and exists(select from public.appointments a
          where a.hospital_id=hospital and a.doctor_id=doctor and a.state='IN_CONSULT' and a.deleted_at is null)) then return null; end if;

      if op in ('entry','finish') then
        if op='finish' and current_visit.appointment_id is null then return null; end if;
        if op='entry' then
          if p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
          if ocais_private.desk_arrive(target,hospital,actor,'manual') is null then return null; end if;
          now_at:=clock_timestamp();
        end if;
        if current_visit.appointment_id is not null then
          update ocais_private.consultations c set finished_at=now_at,finished_by=actor
            where c.appointment_id=current_visit.appointment_id;
          update public.appointments a set state='COMPLETED',consultation_end_time=now_at,
            actual_duration_minutes=floor(extract(epoch from (now_at-current_visit.started_at))/60)::integer
            where a.id=current_visit.appointment_id;
          with activated as (
            update ocais_private.staff_restrictions r set deferred=false,starts_at=now_at,
              ends_at=now_at+make_interval(mins=>r.duration_minutes),version=r.version+1
              where r.hospital_id=hospital and r.active and r.deferred
                and not exists(select from ocais_private.consultations c where c.hospital_id=hospital and c.finished_at is null
                  and (r.assignment_id is null or c.assignment_id=r.assignment_id))
              returning r.id
          )
          insert into public.audit_logs(hospital_id,user_id,role,action,entity_type,entity_id,request_id)
            select hospital,actor,actor_role,'phase7g_break_activated','consultation',activated.id,request from activated;
        end if;
        if op='entry' then
          insert into ocais_private.consultations(appointment_id,hospital_id,assignment_id,doctor_id,treating_staff,started_at,started_by)
            values(target,hospital,assignment,doctor,treating_staff,now_at,actor);
          update public.appointments a set state='IN_CONSULT',consultation_start_time=now_at,
            consultation_end_time=null,actual_duration_minutes=null where a.id=target;
        else
          target:=current_visit.appointment_id;
        end if;
        result:=jsonb_build_object('state',case when op='entry' then 'consulting' else 'completed' end,'id',target);
      else
        if target_state is null then return null; end if;
        if op='call' and target_state<>'waiting' or op='mark_missed' and target_state<>'missed'
          or op='mark_missed' and not exists(select from ocais_private.queue_marks m where m.appointment_id=target and m.called_at is not null)
          or op='recall' and target_state<>'missed'
          or op='hold' and (target_state not in ('waiting','missed') or coalesce(held_at+interval '30 minutes'<=now_at,false))
          or op='unhold' and (target_state<>'held' or held_at+interval '30 minutes'<=now_at)
          or op in ('recall','hold','unhold') and p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
        insert into ocais_private.queue_marks(appointment_id) values(target) on conflict do nothing;
        update ocais_private.queue_marks m set
          called_at=case when op='call' then now_at end,
          missed=(op='mark_missed'),held=(op='hold'),
          first_held_at=case when op='hold' then coalesce(m.first_held_at,now_at) else m.first_held_at end,
          return_order=case when op in ('recall','unhold') then nextval('ocais_private.queue_return_order') else m.return_order end
          where m.appointment_id=target;
        result:=jsonb_build_object('state',case op when 'call' then 'called' when 'mark_missed' then 'missed'
          when 'hold' then 'held' else 'waiting' end,'id',target);
      end if;
      insert into ocais_private.queue_revisions values(assignment,1)
        on conflict(assignment_id) do update set revision=queue_revisions.revision+1 returning queue_revisions.revision into revision;
      result:=result||jsonb_build_object('revision',revision);
    end if;
  else return null;
  end if;

  insert into ocais_private.consultation_commands values(hospital,actor,assignment,actor_role,request,fingerprint,result);
  insert into public.audit_logs(hospital_id,user_id,role,action,entity_type,entity_id,request_id)
    values(hospital,actor,actor_role,'phase7g_'||op,'consultation',coalesce((result->>'id')::uuid,assignment),request);
  return result;
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  return null;
end $$;

revoke all on function ocais_private.consultation_projection_valid(public.appointments,public.appointments),
  ocais_private.consultation_grace(uuid,uuid,timestamptz,timestamptz),
  ocais_private.consultation_staff_context(text),
  ocais_private.consultation_queue_rows(uuid,uuid,uuid,date,timestamptz),
  public.phase7g_queue(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7g_queue(text,jsonb) to service_role;

create or replace function ocais_private.booking_guard_visit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.booking_reservation_id is null and exists (
      select from ocais_private.branch_cases b where b.id=new.hospital_id and b.approved_revision is not null
    ) then raise insufficient_privilege using message='Use governed booking'; end if;
    if new.booking_reservation_id is not null and not exists (
      select from ocais_private.booking_reservations r where r.id=new.booking_reservation_id and r.state='confirmed'
        and r.hospital_id=new.hospital_id and r.doctor_id=new.doctor_id and r.beneficiary is not distinct from new.patient_id
        and r.desk_subject_id is not distinct from new.desk_subject_id
        and r.service_date=new.slot_date and r.appointment_id is null and new.state='BOOKED'
    ) then raise insufficient_privilege using message='Invalid booking claim'; end if;
    return new;
  end if;
  if tg_op='DELETE' then
    if old.booking_reservation_id is not null then raise insufficient_privilege using message='Retain booking history'; end if;
    return old;
  end if;
  if (old.id,old.hospital_id,old.doctor_id,old.slot_date,old.token_number,old.booking_reservation_id)
     is distinct from (new.id,new.hospital_id,new.doctor_id,new.slot_date,new.token_number,new.booking_reservation_id) then
    raise insufficient_privilege using message='Token allocation is immutable';
  end if;
  if old.booking_reservation_id is not null and
    (to_jsonb(old)-'updated_at') is distinct from (to_jsonb(new)-'updated_at')
    and not ocais_private.consultation_projection_valid(old,new)
    and not (
      new.state='CANCELLED' and old.state='BOOKED'
      and (to_jsonb(old)-array['state','updated_at']) is not distinct from (to_jsonb(new)-array['state','updated_at'])
      and exists(select from ocais_private.booking_reservations r
        where r.id=old.booking_reservation_id and r.state='cancelled')
    ) then raise insufficient_privilege using message='Use governed booking transition'; end if;
  return new;
end $$;

-- Existing scheduled restriction writers share the operation locks with booking and handover.
alter function public.phase7c_schedule_command(text,jsonb) set schema ocais_private;
revoke all on function ocais_private.phase7c_schedule_command(text,jsonb) from public,anon,authenticated,service_role;
create function public.phase7c_schedule_command(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if p_input->>'action' in ('restriction_set','restriction_end') then
    perform ocais_private.lock_administrator_guard();
    perform ocais_private.booking_lock();
    if ocais_private.consultation_staff_context(p_actor) is null then return null; end if;
  end if;
  return ocais_private.phase7c_schedule_command(p_actor,p_input);
end $$;
revoke all on function public.phase7c_schedule_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7c_schedule_command(text,jsonb) to service_role;
