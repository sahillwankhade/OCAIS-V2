-- Phase 7H adds protected hold evidence to the existing Phase 7G queue.
alter table ocais_private.queue_marks add column hold_cycle bigint not null default 0;
update ocais_private.queue_marks set hold_cycle=1 where first_held_at is not null;

create table ocais_private.queue_returns (
  appointment_id uuid not null references public.appointments(id),
  hold_cycle bigint not null,
  actor uuid not null references public.staff_accounts(id),
  accepted_at timestamptz not null,
  return_order bigint not null unique,
  primary key(appointment_id,hold_cycle)
);
create table ocais_private.queue_signals (
  hospital_id uuid not null references public.hospitals(id),
  observed_at timestamptz not null,
  primary key(hospital_id,observed_at)
);
create table ocais_private.queue_expiries (
  appointment_id uuid primary key references public.appointments(id),
  hold_cycle bigint not null,
  reviewed_by uuid not null references public.staff_accounts(id),
  expired_at timestamptz not null
);
create table ocais_private.queue_disruptions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id),
  started_at timestamptz not null,
  ended_at timestamptz,
  actor uuid not null references public.staff_accounts(id),
  check(ended_at>=started_at)
);
create unique index queue_disruption_open on ocais_private.queue_disruptions(hospital_id) where ended_at is null;
-- Entitlement evidence is isolated, expires, and has no product-facing activation RPC.
create table ocais_private.queue_travel_destinations (
  hospital_id uuid primary key references public.hospitals(id),
  latitude double precision not null check(latitude between -90 and 90),
  longitude double precision not null check(longitude between -180 and 180)
);
create table ocais_private.queue_test_entitlements (
  appointment_id uuid primary key references public.appointments(id),
  patient_id uuid not null references public.patients(id),
  fixture_digest bytea not null references ocais_private.booking_synthetic_keys(digest) on delete cascade,
  expires_at timestamptz not null
);
alter table ocais_private.staff_policy_versions add column arrival_buffer_minutes integer not null default 20
  check(arrival_buffer_minutes between 0 and 120);

do $$
declare n text;
begin
  foreach n in array array['queue_returns','queue_expiries','queue_disruptions','queue_test_entitlements','queue_signals','queue_travel_destinations'] loop
    execute format('alter table ocais_private.%I enable row level security',n);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',n);
  end loop;
end $$;

-- The same ordering expression serves staff, private tracking and anonymous displays.
create function ocais_private.queue_order(p_hospital uuid,p_doctor uuid,p_assignment uuid,p_day date,p_at timestamptz)
returns table(id uuid,token integer,queue_position bigint)
language sql stable set search_path='' as $$
  select q.id,q.token,row_number() over(order by (q.state='called') desc,q.return_order nulls last,q.token,q.id)
  from ocais_private.consultation_queue_rows(p_hospital,p_doctor,p_assignment,p_day,p_at) q
  where q.state in ('waiting','called')
$$;

create function ocais_private.queue_estimate(p_hospital uuid,p_doctor uuid,p_assignment uuid,p_day date,p_at timestamptz)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  policy ocais_private.staff_policy_versions;
  capacity jsonb;
  sample_count integer;
  low_minutes numeric;
  high_minutes numeric;
  active_since timestamptz;
  delay_minutes integer;
  break_until timestamptz;
  blocked boolean;
  lower_base numeric;
  upper_base numeric;
  total integer;
begin
  select * into policy from ocais_private.staff_policy_versions p
    where p.hospital_id=p_hospital and p.superseded_at is null and (p.assignment_id=p_assignment or p.assignment_id is null)
    order by p.assignment_id nulls last limit 1;
  select count(*),percentile_cont(0.25) within group(order by minutes),
    percentile_cont(0.75) within group(order by minutes)
  into sample_count,low_minutes,high_minutes from (
    select extract(epoch from (c.finished_at-c.started_at))/60 as minutes
    from ocais_private.consultations c where c.hospital_id=p_hospital and c.assignment_id=p_assignment
      and c.finished_at is not null and c.finished_at-c.started_at between interval '1 minute' and interval '4 hours'
    order by c.finished_at desc limit 60
  ) historic;
  if sample_count<5 then
    low_minutes:=coalesce(policy.consultation_duration_minutes,5)*0.75;
    high_minutes:=coalesce(policy.consultation_duration_minutes,5)*1.5;
  end if;
  low_minutes:=greatest(low_minutes,1);
  high_minutes:=greatest(high_minutes,low_minutes+1);
  select c.started_at into active_since from ocais_private.consultations c
    where c.hospital_id=p_hospital and c.doctor_id=p_doctor and c.finished_at is null;
  select greatest(d.delay_minutes,0) into delay_minutes from public.doctors d where d.id=p_doctor;
  select max(r.ends_at),coalesce(bool_or(r.ends_at is null),false) into break_until,blocked
    from ocais_private.staff_restrictions r where r.hospital_id=p_hospital
      and (r.assignment_id=p_assignment or r.assignment_id is null) and r.kind='break' and r.active
      and (r.deferred or r.starts_at<=p_at and (r.ends_at is null or r.ends_at>p_at));
  capacity:=ocais_private.phase7d_availability(p_assignment,p_day);
  blocked:=blocked or capacity is null or exists(select from jsonb_array_elements_text(capacity->'reasons') x(reason)
    where x.reason not in ('capacity_full','booking_stop','break','cutoff','booking_cutoff','outside_opening_window'))
    or coalesce((capacity#>>'{boundaries,periodEnd}')::timestamptz<=p_at,true)
    or exists(select from ocais_private.queue_disruptions d where d.hospital_id=p_hospital and d.ended_at is null);
  blocked:=blocked or exists(select from public.appointments a where a.hospital_id=p_hospital
    and a.doctor_id=p_doctor and a.state='IN_CONSULT' and a.deleted_at is null
    and not exists(select from ocais_private.consultations c where c.appointment_id=a.id and c.finished_at is null));
  select count(*) into total from ocais_private.queue_order(p_hospital,p_doctor,p_assignment,p_day,p_at);
  -- A consultation may finish while a timed break runs, so use the later constraint.
  lower_base:=greatest(coalesce(extract(epoch from (break_until-p_at))/60,0),
     coalesce(low_minutes-extract(epoch from(p_at-active_since))/60,0),coalesce(delay_minutes,0),0);
  upper_base:=greatest(coalesce(extract(epoch from (break_until-p_at))/60,0),
     case when active_since is null then 0 else greatest(high_minutes-extract(epoch from(p_at-active_since))/60,1) end,
     coalesce(delay_minutes,0),0);
  return jsonb_build_object('model',1,'samples',sample_count,'asOf',p_at,'waitingCount',total,
    'arrivalBufferMinutes',coalesce(policy.arrival_buffer_minutes,20),'available',not blocked,
    'congested',case when not blocked then p_at+make_interval(secs=>(upper_base+total*high_minutes)*60)
      > (capacity#>>'{boundaries,periodEnd}')::timestamptz end,
    'rows',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'position',q.queue_position,
        'earliest',case when not blocked then p_at+make_interval(secs=>(lower_base+(q.queue_position-1)*low_minutes)*60) end,
        'latest',case when not blocked then p_at+make_interval(secs=>(upper_base+(q.queue_position-1)*high_minutes)*60) end)
        order by q.queue_position) from ocais_private.queue_order(p_hospital,p_doctor,p_assignment,p_day,p_at) q),'[]'::jsonb));
end $$;

-- A protected cancellation changes only the visit's operational state, retaining the confirmed claim.
create function ocais_private.queue_expiry_valid(p_old public.appointments,p_new public.appointments)
returns boolean language sql stable set search_path='' as $$
  select p_old.state in ('BOOKED','CHECKED_IN') and p_new.state='NO_SHOW'
    and (to_jsonb(p_old)-array['state','updated_at']) is not distinct from (to_jsonb(p_new)-array['state','updated_at'])
    and exists(select from ocais_private.queue_expiries e where e.appointment_id=p_new.id)
$$;

-- Every interval must contain server-observed facility traffic. A single disconnected browser never declares a facility outage.
create function ocais_private.queue_continuous(p_hospital uuid,p_start timestamptz,p_deadline timestamptz,p_now timestamptz)
returns boolean language sql stable set search_path='' as $$
  select p_now>=p_deadline and not exists(
    select from generate_series(p_start,p_deadline,interval '20 seconds') t
    where not exists(select from ocais_private.queue_signals s where s.hospital_id=p_hospital
      and s.observed_at between t-interval '10 seconds' and t+interval '20 seconds'))
$$;

create function public.phase7h_patient_queue(p_actor text,p_fixture_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare patient uuid; now_at timestamptz:=clock_timestamp();
begin
  patient:=ocais_private.phase7d_patient_owner(p_actor,false);
  if patient is null then return null; end if;
  return jsonb_build_object('visits',coalesce((
    select jsonb_agg(jsonb_build_object('id',a.id,'token',a.token_number,'doctor',d.full_name,'hospital',h.name,
      'state',coalesce(q.state,lower(a.state::text)),'arrivedAt',v.arrived_at,
      'estimate',e.item,'destination',case when destination.hospital_id is not null then jsonb_build_object('latitude',destination.latitude,'longitude',destination.longitude) end,'arrivalBufferMinutes',(estimate.value->>'arrivalBufferMinutes')::integer,
      'asOf',now_at) order by a.slot_date,a.token_number)
    from ocais_private.queue_test_entitlements t
    join public.appointments a on a.id=t.appointment_id and a.deleted_at is null
    join public.hospitals h on h.id=a.hospital_id and h.deleted_at is null
    join public.doctors d on d.id=a.doctor_id
    join ocais_private.booking_synthetic_keys k on k.digest=t.fixture_digest and k.expires_at>now_at
    join ocais_private.phase7d_doctors() actor_doctor on actor_doctor.id=a.doctor_id and actor_doctor.hospital_id=a.hospital_id
    left join ocais_private.desk_arrivals v on v.appointment_id=a.id
    left join ocais_private.queue_travel_destinations destination on destination.hospital_id=a.hospital_id
    left join lateral ocais_private.consultation_queue_rows(a.hospital_id,a.doctor_id,actor_doctor.assignment_id,
      (now_at at time zone h.timezone)::date,now_at) q on q.id=a.id
    cross join lateral (select ocais_private.queue_estimate(a.hospital_id,a.doctor_id,actor_doctor.assignment_id,
      (now_at at time zone h.timezone)::date,now_at) as value) estimate
    left join lateral jsonb_array_elements(estimate.value->'rows') e(item) on e.item->>'id'=a.id::text
    where t.patient_id=patient and t.expires_at>now_at and t.fixture_digest=extensions.digest(p_fixture_key,'sha256')
      and ocais_private.desk_visit_allowed(a,patient)
  ),'[]'::jsonb));
end $$;

revoke all on function ocais_private.queue_order(uuid,uuid,uuid,date,timestamptz),
  ocais_private.queue_estimate(uuid,uuid,uuid,date,timestamptz),
  ocais_private.queue_expiry_valid(public.appointments,public.appointments),
  ocais_private.queue_continuous(uuid,timestamptz,timestamptz,timestamptz),
  public.phase7h_patient_queue(text,text) from public,anon,authenticated,service_role;
grant execute on function public.phase7h_patient_queue(text,text) to service_role;

create or replace function public.phase7g_queue(p_actor text,p_input jsonb)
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
  estimates jsonb;
  mark ocais_private.queue_marks;
  verified_return ocais_private.queue_returns;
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
    (op not in ('start_break','end_break','set_booking_stop','disruption_start','disruption_end') or p_input->'hospitalWide' is distinct from 'true'::jsonb)
  then return null; end if;
  if actor_role='admin' and op not in ('read','reconcile','start_break','end_break','set_booking_stop','disruption_start','disruption_end') then return null; end if;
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
  select q.id into candidate from ocais_private.queue_order(hospital,doctor,assignment,local_day,now_at) q where q.queue_position=1;
  select exists(select from ocais_private.staff_restrictions r where r.hospital_id=hospital and r.kind='break'
    and (r.assignment_id is null or r.assignment_id=assignment) and r.active
    and (r.deferred or r.starts_at<=now_at and (r.ends_at is null or now_at<r.ends_at))) into admission_paused;

  admission_paused:=admission_paused or exists(select from ocais_private.queue_disruptions d
    where d.hospital_id=hospital and d.ended_at is null);
  if op='read' then
    insert into ocais_private.queue_signals values(hospital,date_bin(interval '10 seconds',now_at,'2000-01-01'::timestamptz))
      on conflict do nothing;
    estimates:=ocais_private.queue_estimate(hospital,doctor,assignment,local_day,now_at);
    return jsonb_build_object('waitingCount',estimates->'waitingCount','estimateAvailable',estimates->'available',
      'model',estimates->'model','samples',estimates->'samples','congested',estimates->'congested',
      'disrupted',exists(select from ocais_private.queue_disruptions d where d.hospital_id=hospital and d.ended_at is null),
      'revision',revision,'asOf',now_at,'current',current_visit.appointment_id,
      'next',case when not admission_paused then candidate end,'admissionPaused',admission_paused,
      'rows',coalesce((select jsonb_agg((to_jsonb(q)-'return_order')||jsonb_build_object(
          'position',e.item->'position','earliest',e.item->'earliest','latest',e.item->'latest') order by q.token,q.id)
        from ocais_private.consultation_queue_rows(hospital,doctor,assignment,local_day,now_at) q
        left join lateral jsonb_array_elements(estimates->'rows') e(item) on e.item->>'id'=q.id::text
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

  if op in ('disruption_start','disruption_end') then
    if actor_role not in ('receptionist','admin') or p_input->'hospitalWide' is distinct from 'true'::jsonb
      or p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
    if op='disruption_start' then
      if exists(select from ocais_private.queue_disruptions d where d.hospital_id=hospital and d.ended_at is null) then return null; end if;
      insert into ocais_private.queue_disruptions(hospital_id,started_at,actor) values(hospital,now_at,actor) returning id into target;
    else
      update ocais_private.queue_disruptions d set ended_at=now_at where d.hospital_id=hospital and d.ended_at is null returning d.id into target;
      if target is null then return null; end if;
    end if;
    result:=jsonb_build_object('state',case when op='disruption_start' then 'disruption' else 'restored' end,'id',target);
  elsif op in ('start_break','end_break','set_booking_stop') then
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
  elsif op in ('entry','finish','arrival','call','mark_missed','recall','hold','unhold','verify_return','expire_hold') then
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
        select * into mark from ocais_private.queue_marks m where m.appointment_id=target;
        if op in ('verify_return','expire_hold') then
          if target_state<>'held' or p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
          if op='verify_return' then
            if now_at>=held_at+interval '30 minutes' then return null; end if;
            if ocais_private.desk_arrive(target,hospital,actor,'manual') is null then return null; end if;
            insert into ocais_private.queue_returns values(target,mark.hold_cycle,actor,now_at,nextval('ocais_private.queue_return_order'))
              on conflict(appointment_id,hold_cycle) do nothing;
            select * into verified_return from ocais_private.queue_returns e where e.appointment_id=target and e.hold_cycle=mark.hold_cycle;
            update ocais_private.queue_marks m set held=false,return_order=verified_return.return_order where m.appointment_id=target;
            result:=jsonb_build_object('state','waiting','id',target);
          else
            if now_at<held_at+interval '30 minutes' then return null; end if;
            select * into verified_return from ocais_private.queue_returns e where e.appointment_id=target
              and e.hold_cycle=mark.hold_cycle and e.accepted_at<held_at+interval '30 minutes';
            if found then
              update ocais_private.queue_marks m set held=false,return_order=verified_return.return_order where m.appointment_id=target;
              result:=jsonb_build_object('state','waiting','id',target);
            elsif p_input->'continuityVerified' is distinct from 'true'::jsonb
              or admission_paused or not ocais_private.queue_continuous(hospital,held_at,held_at+interval '30 minutes',now_at)
              or exists(select from ocais_private.queue_disruptions d where d.hospital_id=hospital
                and d.started_at<now_at and coalesce(d.ended_at,now_at)>=held_at)
              or exists(select from ocais_private.desk_arrivals v where v.appointment_id=target and v.arrived_at>=held_at)
              then return null;
            else
              insert into ocais_private.queue_expiries values(target,mark.hold_cycle,actor,now_at);
              update public.appointments a set state='NO_SHOW' where a.id=target;
              update ocais_private.queue_marks m set held=false where m.appointment_id=target;
              result:=jsonb_build_object('state','no_show','id',target);
            end if;
          end if;
        else
        if op='call' and target_state<>'waiting' or op='mark_missed' and target_state<>'missed'
          or op='mark_missed' and not exists(select from ocais_private.queue_marks m where m.appointment_id=target and m.called_at is not null)
          or op='recall' and target_state<>'missed'
          or op='hold' and (target_state not in ('waiting','called','missed') or coalesce(held_at+interval '30 minutes'<=now_at,false))
          or op='unhold' and (target_state<>'held' or held_at+interval '30 minutes'<=now_at)
          or op in ('recall','hold','unhold') and p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
        if op in ('unhold','recall') and ocais_private.desk_arrive(target,hospital,actor,'manual') is null then return null; end if;
        if op='unhold' then
          insert into ocais_private.queue_returns values(target,mark.hold_cycle,actor,now_at,nextval('ocais_private.queue_return_order'))
            on conflict(appointment_id,hold_cycle) do nothing;
        end if;
        insert into ocais_private.queue_marks(appointment_id) values(target) on conflict do nothing;
        update ocais_private.queue_marks m set
          called_at=case when op='call' then now_at end,
          missed=(op='mark_missed'),held=(op='hold'),
          first_held_at=case when op='hold' then coalesce(m.first_held_at,now_at) else m.first_held_at end,
          hold_cycle=case when op='hold' then m.hold_cycle+1 else m.hold_cycle end,
          return_order=case when op='unhold' then coalesce(
            (select e.return_order from ocais_private.queue_returns e where e.appointment_id=target and e.hold_cycle=m.hold_cycle),
            nextval('ocais_private.queue_return_order')) when op='recall' then nextval('ocais_private.queue_return_order') else m.return_order end
          where m.appointment_id=target;
        result:=jsonb_build_object('state',case op when 'call' then 'called' when 'mark_missed' then 'missed'
          when 'hold' then 'held' else 'waiting' end,'id',target);
        end if;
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
    and not ocais_private.queue_expiry_valid(old,new)
    and not (
      new.state='CANCELLED' and old.state='BOOKED'
      and (to_jsonb(old)-array['state','updated_at']) is not distinct from (to_jsonb(new)-array['state','updated_at'])
      and exists(select from ocais_private.booking_reservations r
        where r.id=old.booking_reservation_id and r.state='cancelled')
    ) then raise insufficient_privilege using message='Use governed booking transition'; end if;
  return new;
end $$;



create or replace function ocais_private.consultation_queue_rows(p_hospital uuid,p_doctor uuid,p_assignment uuid,p_day date,p_at timestamptz)
returns table (id uuid,token integer,state text,arrived_at timestamptz,started_at timestamptz,finished_at timestamptz,
  note_status text, return_order bigint, grace_seconds integer, first_held_at timestamptz)
language sql stable set search_path='' as $$
  select a.id,a.token_number,
    case when a.state='IN_CONSULT' then 'consulting'
      when a.state='COMPLETED' then 'completed'
      when a.state='NO_SHOW' then 'no_show'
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
    and a.state in ('BOOKED','CHECKED_IN','IN_CONSULT','COMPLETED','NO_SHOW')
    and (r.id is null or r.state='confirmed')
    and (r.id is null or r.assignment_id=p_assignment)
$$;


CREATE OR REPLACE FUNCTION public.read_station_display(p_device_id uuid, p_credential text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE station ocais_private.station_leases; result jsonb; local_date date;
BEGIN
    station := ocais_private.authorize_station(p_device_id, p_credential, 'DISPLAY');
    IF station.device_id IS NULL THEN RETURN NULL; END IF;
    SELECT (clock_timestamp() AT TIME ZONE h.timezone)::date INTO local_date FROM public.hospitals h WHERE h.id = station.hospital_id;
    SELECT jsonb_build_object(
        'doctorName', d.full_name, 'cabin', d.cabin_number, 'delayMinutes', greatest(0, d.delay_minutes),
        'currentToken', (SELECT a.token_number FROM public.appointments a
            WHERE a.hospital_id = station.hospital_id AND a.doctor_id = d.id AND (a.slot_date = local_date or exists(select from ocais_private.consultations c
                where c.appointment_id=a.id and c.finished_at is null))
              AND a.deleted_at IS NULL AND a.state = 'IN_CONSULT'
            ORDER BY a.consultation_start_time DESC NULLS LAST, a.token_number LIMIT 1),
        'upcomingTokens', (SELECT coalesce(jsonb_agg(q.token ORDER BY q.queue_position), '[]'::jsonb)
            FROM (SELECT k.token,k.queue_position FROM ocais_private.queue_order(station.hospital_id,d.id,
              (select p.assignment_id from ocais_private.phase7d_doctors() p where p.id=d.id),local_date,clock_timestamp()) k
              ORDER BY k.queue_position LIMIT 10) q))
    INTO result FROM public.doctors d WHERE d.id = station.doctor_id;
    IF station.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;
    RETURN result;
END;
$$;


alter function ocais_private.phase7d_availability(uuid,date) rename to phase7h_base_availability;
create function ocais_private.phase7d_availability(p_assignment uuid,p_date date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  result:=ocais_private.phase7h_base_availability(p_assignment,p_date);
  if result is not null and exists(select from ocais_private.staff_assignments a join ocais_private.queue_disruptions d
    on d.hospital_id=a.hospital_id and d.ended_at is null where a.id=p_assignment) then
    result:=jsonb_set(jsonb_set(result,'{allowed,booking}','false'),'{allowed,entry}','false');
    result:=jsonb_set(result,'{reasons}',(result->'reasons')||'["facility_disruption"]'::jsonb);
  elsif result is not null and exists(select from ocais_private.staff_assignments a
    cross join lateral (select max(s.observed_at) as latest from ocais_private.queue_signals s
      where s.hospital_id=a.hospital_id) proof
    where a.id=p_assignment and proof.latest<clock_timestamp()-interval '60 seconds') then
    -- Uncertain facility contact stops intake until a fresh authorized signal, without declaring a hospital outage.
    result:=jsonb_set(result,'{allowed,booking}','false');
    result:=jsonb_set(result,'{reasons}',(result->'reasons')||'["facility_signal_uncertain"]'::jsonb);
  end if;
  return result;
end $$;
revoke all on function ocais_private.phase7d_availability(uuid,date),ocais_private.phase7h_base_availability(uuid,date)
  from public,anon,authenticated,service_role;

create or replace function ocais_private.booking_receipt(r ocais_private.booking_reservations)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id,'hospitalId',r.hospital_id,'hospital',h.name,
    'doctorId',r.doctor_id,'doctor',d.full_name,'serviceDate',r.service_date,'expiresAt',r.expires_at,
    'state',case when r.disruption_at is not null and r.state='confirmed' then 'disrupted'
      when r.state='confirmed' and a.state in ('NO_SHOW','COMPLETED','IN_CONSULT') then lower(a.state::text)
      when r.state='reserved' and r.expires_at<=statement_timestamp() then 'expired' else r.state end,
    'amountPaise',r.amount_paise,'currency',r.currency,'appointmentId',r.appointment_id,
    'token',a.token_number,'queueState',case when r.state='confirmed' and r.disruption_at is null then
      (select q.state from ocais_private.consultation_queue_rows(r.hospital_id,r.doctor_id,r.assignment_id,r.service_date,statement_timestamp()) q
        where q.id=a.id) end)
  from public.hospitals h join public.doctors d on d.id=r.doctor_id
  left join public.appointments a on a.id=r.appointment_id where h.id=r.hospital_id
$$;


create or replace function ocais_private.consultation_grace(p_hospital uuid,p_assignment uuid,p_called timestamptz,p_at timestamptz)
returns interval language sql stable set search_path='' as $$
  select case when p_called is not null then make_interval(mins=>coalesce((select v.call_grace_minutes from ocais_private.staff_policy_versions v
      where v.hospital_id=p_hospital and v.superseded_at is null and (v.assignment_id=p_assignment or v.assignment_id is null)
      order by v.assignment_id nulls last limit 1),5))-(p_at-p_called)+coalesce((
    select sum(upper(span)-lower(span))
    from unnest((select range_agg(tstzrange(s.begins,s.ends))
      from (
        select greatest(coalesce(r.queued_at,r.starts_at),r.created_at,p_called) as begins,least(r.ends_at,r.ended_at,p_at) as ends
        from ocais_private.staff_restrictions r where r.hospital_id=p_hospital and r.kind='break'
          and (r.assignment_id is null or r.assignment_id=p_assignment)
        union all
        select greatest(d.started_at,p_called),least(d.ended_at,p_at)
        from ocais_private.queue_disruptions d where d.hospital_id=p_hospital
      ) s where s.begins<s.ends)) as breaks(span)
  ),interval '0') end
$$;
