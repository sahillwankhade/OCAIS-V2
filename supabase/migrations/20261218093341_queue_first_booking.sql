-- Phase 7E. Capacity, token history and checkout evidence are private transaction authority.
create table ocais_private.booking_days (
  hospital_id uuid not null,
  doctor_id uuid not null,
  service_date date not null,
  last_token integer not null check(last_token>=0),
  quarantined boolean not null default false,
  primary key(hospital_id,doctor_id,service_date)
);
create table ocais_private.booking_tokens (
  appointment_id uuid primary key,
  hospital_id uuid not null,
  doctor_id uuid not null,
  service_date date not null,
  token_number integer not null,
  queue_first boolean not null
);
create index booking_token_history on ocais_private.booking_tokens(hospital_id,doctor_id,service_date,token_number);
create unique index booking_allocated_token on ocais_private.booking_tokens(hospital_id,doctor_id,service_date,token_number)
  where queue_first;
insert into ocais_private.booking_tokens
select id,hospital_id,doctor_id,slot_date,token_number,false from public.appointments;
insert into ocais_private.booking_days
select hospital_id,doctor_id,service_date,greatest(0,max(token_number)),count(*)<>count(distinct token_number)
from ocais_private.booking_tokens group by hospital_id,doctor_id,service_date;

create table ocais_private.booking_reservations (
  id uuid primary key default gen_random_uuid(),
  initiator uuid not null,
  beneficiary uuid not null references public.patients(id),
  family_id uuid references ocais_private.patient_family(id),
  hospital_id uuid not null references public.hospitals(id),
  doctor_id uuid not null references public.doctors(id),
  assignment_id uuid not null,
  service_date date not null,
  lane text not null check(lane in ('general','walkin')),
  state text not null default 'reserved' check(state in ('reserved','confirmed','cancelled','expired','reconcile')),
  amount_paise integer not null,
  currency text not null default 'INR' check(currency='INR'),
  expires_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  appointment_id uuid unique references public.appointments(id),
  disruption_at timestamptz,
  policy_id uuid not null references ocais_private.staff_policy_versions(id),
  check ((lane='general' and amount_paise=2000) or (lane='walkin' and amount_paise=0)),
  foreign key(assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id)
);
create index booking_reservation_capacity on ocais_private.booking_reservations(hospital_id,doctor_id,service_date,state,expires_at);
create index booking_reservation_quota on ocais_private.booking_reservations(initiator,beneficiary,state,expires_at);
create unique index booking_active_demand on ocais_private.booking_reservations(beneficiary,hospital_id,doctor_id,service_date)
where state in ('reserved','confirmed');

alter table public.appointments add column booking_reservation_id uuid unique references ocais_private.booking_reservations(id);
alter table public.appointments alter column slot_start_time drop not null, alter column slot_end_time drop not null;
alter table public.appointments add constraint appointment_model_slots check (
  (booking_reservation_id is null and slot_start_time is not null and slot_end_time is not null)
  or (booking_reservation_id is not null and slot_start_time is null and slot_end_time is null)
);

create table ocais_private.booking_windows (
  hospital_id uuid primary key references public.hospitals(id),
  minutes integer not null check(minutes between 3 and 10),
  actor uuid not null,
  changed_at timestamptz not null default clock_timestamp()
);
create table ocais_private.booking_commands (
  actor uuid not null,
  request_id uuid not null,
  fingerprint bytea not null,
  reservation uuid references ocais_private.booking_reservations(id),
  result jsonb not null,
  primary key(actor,request_id)
);
create table ocais_private.booking_events (
  reservation_id uuid not null references ocais_private.booking_reservations(id),
  revision integer not null,
  action text not null,
  actor uuid not null,
  occurred_at timestamptz not null default clock_timestamp(),
  primary key(reservation_id,revision)
);
-- Actual provider evidence belongs to 7I. The only available writer requires an isolated fixture credential.
create table ocais_private.booking_synthetic_keys (
  digest bytea primary key,
  expires_at timestamptz not null
);
create table ocais_private.booking_checkout_evidence (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique references ocais_private.booking_reservations(id),
  environment text not null check(environment='synthetic'),
  amount_paise integer not null check(amount_paise=2000),
  currency text not null check(currency='INR'),
  verified_at timestamptz not null default clock_timestamp()
);

do $$
declare name text;
begin
  foreach name in array array['booking_days','booking_tokens','booking_reservations','booking_commands',
    'booking_events','booking_windows','booking_synthetic_keys','booking_checkout_evidence'] loop
    execute format('alter table ocais_private.%I enable row level security',name);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',name);
  end loop;
end $$;

create function ocais_private.booking_record_token()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into ocais_private.booking_tokens values
    (new.id,new.hospital_id,new.doctor_id,new.slot_date,new.token_number,new.booking_reservation_id is not null);
  insert into ocais_private.booking_days values(new.hospital_id,new.doctor_id,new.slot_date,greatest(0,new.token_number),
    exists (select from ocais_private.booking_tokens t where t.hospital_id=new.hospital_id and t.doctor_id=new.doctor_id
      and t.service_date=new.slot_date and t.token_number=new.token_number and t.appointment_id<>new.id))
  on conflict(hospital_id,doctor_id,service_date) do update set
    last_token=greatest(booking_days.last_token,excluded.last_token),
    quarantined=booking_days.quarantined or excluded.quarantined;
  return new;
end $$;
create trigger record_booking_token after insert on public.appointments
for each row execute function ocais_private.booking_record_token();

-- Existing legacy paths retain their scope on historical tenants. Queue-first writes need a live claim.
create function ocais_private.booking_guard_visit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.booking_reservation_id is null and exists (
      select from ocais_private.branch_cases b where b.id=new.hospital_id and b.approved_revision is not null
    ) then raise insufficient_privilege using message='Use governed booking'; end if;
    if new.booking_reservation_id is not null and not exists (
      select from ocais_private.booking_reservations r where r.id=new.booking_reservation_id and r.state='confirmed'
        and r.hospital_id=new.hospital_id and r.doctor_id=new.doctor_id and r.beneficiary=new.patient_id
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
    and not (
      new.state='CANCELLED' and old.state='BOOKED'
      and (to_jsonb(old)-array['state','updated_at']) is not distinct from (to_jsonb(new)-array['state','updated_at'])
      and exists(select from ocais_private.booking_reservations r
        where r.id=old.booking_reservation_id and r.state='cancelled')
    ) then raise insufficient_privilege using message='Use governed booking transition'; end if;
  return new;
end $$;
create trigger guard_queue_first_visits before insert or update or delete on public.appointments
for each row execute function ocais_private.booking_guard_visit();

create function ocais_private.booking_guard_payment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.appointments a where a.id=new.appointment_id and a.booking_reservation_id is not null) then
    raise insufficient_privilege using message='Queue booking does not accept legacy payment writes';
  end if;
  return new;
end $$;
create trigger guard_queue_first_payment before insert or update of appointment_id on public.payments
for each row execute function ocais_private.booking_guard_payment();

create function ocais_private.booking_capacity(p_hospital uuid,p_doctor uuid,p_day date)
returns table(committed integer, walkin integer)
language sql stable set search_path='' as $$
  select count(*)::integer,count(*) filter(where physical)::integer
  from (
    select a.is_walk_in as physical from public.appointments a
      where a.hospital_id=p_hospital and a.doctor_id=p_doctor and a.slot_date=p_day
        and a.booking_reservation_id is null
    union all
    select r.lane='walkin' from ocais_private.booking_reservations r
      where r.hospital_id=p_hospital and r.doctor_id=p_doctor and r.service_date=p_day
        and (r.state='confirmed' or (r.state in ('reserved','reconcile') and r.expires_at>statement_timestamp()))
  ) demand
$$;

create function ocais_private.booking_event(p_reservation uuid,p_action text,p_actor uuid)
returns void language sql set search_path='' as $$
  insert into ocais_private.booking_events(reservation_id,revision,action,actor)
  select p_reservation,coalesce(max(e.revision),0)+1,p_action,p_actor
  from ocais_private.booking_events e where e.reservation_id=p_reservation
$$;

create function ocais_private.booking_receipt(r ocais_private.booking_reservations)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id,'hospitalId',r.hospital_id,'hospital',h.name,
    'doctorId',r.doctor_id,'doctor',d.full_name,'serviceDate',r.service_date,'expiresAt',r.expires_at,
    'state',case when r.disruption_at is not null and r.state='confirmed' then 'disrupted'
      when r.state='reserved' and r.expires_at<=statement_timestamp() then 'expired' else r.state end,
    'amountPaise',r.amount_paise,'currency',r.currency,'appointmentId',r.appointment_id,
    'token',a.token_number,'queueState',case when r.state='confirmed' and r.disruption_at is null then 'waiting' end)
  from public.hospitals h join public.doctors d on d.id=r.doctor_id
  left join public.appointments a on a.id=r.appointment_id where h.id=r.hospital_id
$$;

create function ocais_private.booking_lock()
returns void language plpgsql set search_path='' as $$
begin
  -- Checkout is short and has no provider calls. All claim writers share this lock.
  perform pg_advisory_xact_lock(395408,1);
  lock table ocais_private.branch_cases,ocais_private.patient_family,
    ocais_private.patient_purpose_consent,ocais_private.patient_guardian_evidence,
    ocais_private.staff_assignments,ocais_private.staff_professional_verifications,
    ocais_private.staff_policy_versions,ocais_private.staff_schedule_periods,
    ocais_private.staff_schedule_exceptions,ocais_private.staff_attendance_records,
    ocais_private.staff_leave_requests,ocais_private.staff_restrictions,ocais_private.patient_recovery_cases in share mode;
end $$;

create function public.phase7e_booking(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  op text:=p_input->>'action';
  actor_id uuid;
  staff jsonb;
  beneficiary_id uuid;
  family uuid;
  requested uuid;
  hospital uuid;
  doctor uuid;
  staff_assignment uuid;
  period_date date;
  current_time_at timestamptz;
  capacity jsonb;
  policy uuid;
  lane_value text:='general';
  claim ocais_private.booking_reservations;
  expired ocais_private.booking_reservations;
  receipt ocais_private.booking_commands;
  returned jsonb;
  fingerprint bytea;
  deadline interval;
  max_token integer;
  allocated uuid;
  denial jsonb;
  doctor_name text;
  hospital_name text;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or op is null then return null; end if;
  if op in ('walkin_reserve','walkin_confirm','disrupt','reservation_policy') then
    staff:=ocais_private.phase7c_context(p_actor,false);
    if staff->>'kind' is distinct from 'staff' or staff->>'role' not in ('admin','receptionist') then return null; end if;
    actor_id:=(staff->>'actorId')::uuid;
    lane_value:='walkin';
  else
    actor_id:=ocais_private.phase7d_patient_owner(p_actor,false);
  end if;
  if actor_id is null then return null; end if;

  if op='quote' then
    select d.assignment_id,d.name,h.name into staff_assignment,doctor_name,hospital_name
      from ocais_private.phase7d_doctors() d join ocais_private.phase7d_hospitals() h on h.id=d.hospital_id
      where d.id=(p_input->>'doctorId')::uuid and h.id=(p_input->>'hospitalId')::uuid;
    if not found then return '{"state":"unavailable"}'; end if;
    capacity:=ocais_private.phase7d_availability(staff_assignment,null);
    return jsonb_build_object('doctor',doctor_name,'hospital',hospital_name,
      'reasons',capacity->'reasons','state',case
        when capacity is null or exists(select from jsonb_array_elements_text(capacity->'reasons') e(reason)
          where e.reason<>'capacity_full') then 'unavailable'
        when coalesce((capacity#>>'{remaining,general}')::integer,0)<=0 then 'full'
        else 'available' end);
  end if;
  if op='read' then
    return jsonb_build_object(
      'reservations',coalesce((select jsonb_agg(ocais_private.booking_receipt(r) order by r.created_at desc)
        from (select * from ocais_private.booking_reservations b where b.lane='general' and b.initiator=actor_id
          and (b.family_id is null or ocais_private.phase7d_booking_allowed(actor_id,b.family_id))
          order by b.created_at desc limit 100) r),'[]'::jsonb),
      'legacy',coalesce((select jsonb_agg(jsonb_build_object('appointmentId',a.id,'hospital',h.name,
        'doctor',d.full_name,'serviceDate',a.slot_date,'token',a.token_number,'state',lower(a.state::text))
        order by a.slot_date desc) from (
          select * from public.appointments a where a.patient_id=actor_id and a.deleted_at is null
            and a.booking_reservation_id is null order by a.slot_date desc limit 100) a
        join public.hospitals h on h.id=a.hospital_id join public.doctors d on d.id=a.doctor_id),'[]'::jsonb),
      'beneficiaries',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'fullName',f.full_name) order by f.full_name)
        from ocais_private.patient_family f where f.owner=actor_id
          and ocais_private.phase7d_booking_allowed(actor_id,f.id)),'[]'::jsonb));
  end if;

  requested:=(p_input->>'request')::uuid;
  if requested is null then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  if lane_value='walkin' then
    staff:=ocais_private.phase7c_context(p_actor,false);
    if (staff->>'actorId')::uuid is distinct from actor_id or staff->>'role' not in ('admin','receptionist') then
      return null;
    end if;
  elsif ocais_private.phase7d_patient_owner(p_actor,true) is distinct from actor_id then
    return null;
  end if;

  current_time_at:=clock_timestamp();
  if op='reservation_policy' then
    if staff->>'role' is distinct from 'admin' or coalesce((p_input->>'minutes')::integer,0) not between 3 and 10 then return null; end if;
    fingerprint:=extensions.digest((p_input-'fixtureKey')::text,'sha256');
    select * into receipt from ocais_private.booking_commands c where c.actor=actor_id and c.request_id=requested;
    if found then
      if receipt.fingerprint=fingerprint then return receipt.result; end if;
      return null;
    end if;
    insert into ocais_private.booking_windows(hospital_id,minutes,actor)
      values((staff->>'hospitalId')::uuid,(p_input->>'minutes')::integer,actor_id)
    on conflict(hospital_id) do update set minutes=excluded.minutes,actor=excluded.actor,changed_at=clock_timestamp();
    returned:=jsonb_build_object('state','saved','minutes',(p_input->>'minutes')::integer);
    insert into ocais_private.booking_commands(actor,request_id,fingerprint,result)
      values(actor_id,requested,fingerprint,returned);
    return returned;
  end if;
  if op in ('reserve','walkin_reserve') then
    hospital:=(p_input->>'hospitalId')::uuid;
    doctor:=(p_input->>'doctorId')::uuid;
    family:=(p_input->>'familyId')::uuid;
    if lane_value='walkin' then
      if staff->>'hospitalId' is distinct from hospital::text or p_input->'physicallyPresent' is distinct from 'true'::jsonb then return null; end if;
      beneficiary_id:=(p_input->>'beneficiaryId')::uuid;
    elsif family is null then
      beneficiary_id:=actor_id;
    else
      select f.beneficiary into beneficiary_id from ocais_private.patient_family f where f.id=family
        and ocais_private.phase7d_booking_allowed(actor_id,f.id);
    end if;
    if not exists(select from public.patients p where p.id=beneficiary_id and p.deleted_at is null) then return null; end if;
  elsif op in ('confirm','walkin_confirm','cancel','release','disrupt') then
    select * into claim from ocais_private.booking_reservations r where r.id=(p_input->>'id')::uuid for update;
    if not found then return null; end if;
    if op='disrupt' then
      if staff->>'hospitalId' is distinct from claim.hospital_id::text then return null; end if;
    elsif op='walkin_confirm' then
      if staff->>'hospitalId' is distinct from claim.hospital_id::text or claim.lane<>'walkin'
        or claim.initiator<>actor_id or p_input->'physicallyPresent' is distinct from 'true'::jsonb then return null; end if;
    elsif claim.initiator<>actor_id or claim.lane<>'general' or (claim.family_id is not null and
      not ocais_private.phase7d_booking_allowed(actor_id,claim.family_id)) then return null; end if;
    hospital:=claim.hospital_id;
    doctor:=claim.doctor_id;
    staff_assignment:=claim.assignment_id;
    beneficiary_id:=claim.beneficiary;
  else return null;
  end if;

  fingerprint:=extensions.digest((p_input-'fixtureKey')::text,'sha256');
  select * into receipt from ocais_private.booking_commands c where c.actor=actor_id and c.request_id=requested;
  if found then
    if receipt.fingerprint=fingerprint then return receipt.result; end if;
    return null;
  end if;

  -- Model expiry as a durable transition. The deadline also removes the claim from capacity if no caller has arrived yet.
  for expired in
    update ocais_private.booking_reservations r set state='expired'
      where r.state='reserved' and r.expires_at<=current_time_at
        and (r.initiator=actor_id or r.beneficiary=beneficiary_id or
             (r.hospital_id=hospital and r.doctor_id=doctor))
      returning *
  loop
    perform ocais_private.booking_event(expired.id,'Expired',actor_id);
    if expired.id=claim.id then claim:=expired; end if;
  end loop;

  if op in ('reserve','walkin_reserve','confirm','walkin_confirm') then
    select (current_time_at at time zone h.timezone)::date into period_date
      from public.hospitals h where h.id=hospital and h.deleted_at is null for share;
    if op not in ('confirm','walkin_confirm') then
      select d.assignment_id into staff_assignment from ocais_private.phase7d_doctors() d
        where d.id=doctor and d.hospital_id=hospital;
    end if;
    if period_date is not null and exists(
      select from ocais_private.phase7d_doctors() d where d.id=doctor
        and d.hospital_id=hospital and d.assignment_id=staff_assignment) then
      capacity:=ocais_private.phase7d_availability(staff_assignment,period_date);
    end if;
    if capacity is null or exists(select from ocais_private.patient_recovery_cases c
      where c.patient_id=beneficiary_id and c.holds) then
      denial:='{"state":"unavailable"}';
    elsif exists(select from jsonb_array_elements_text(capacity->'reasons') e(reason) where e.reason<>'capacity_full') then
      denial:=jsonb_build_object('state','unavailable','reasons',capacity->'reasons');
    elsif exists(select from ocais_private.booking_days d where d.hospital_id=hospital and d.doctor_id=doctor
      and d.service_date=period_date and d.quarantined)
      or exists(select from ocais_private.booking_tokens t where t.hospital_id=hospital and t.doctor_id=doctor
        and t.service_date=period_date group by t.token_number having count(*)>1) then
      denial:='{"state":"review_required"}';
    end if;
  end if;

  if op in ('reserve','walkin_reserve') then
    if denial is not null then return denial; end if;
    if coalesce((capacity #>> '{remaining,total}')::integer,0)<=0 or
      (lane_value='general' and coalesce((capacity #>> '{remaining,general}')::integer,0)<=0) then
      return '{"state":"full"}';
    end if;
    if exists(select from ocais_private.booking_reservations r where r.beneficiary=beneficiary_id and r.hospital_id=hospital
        and r.doctor_id=doctor and r.service_date=period_date and r.state in ('reserved','confirmed','reconcile'))
      or exists(select from public.appointments a where a.patient_id=beneficiary_id and a.hospital_id=hospital
        and a.doctor_id=doctor and a.slot_date=period_date and a.booking_reservation_id is null
        and a.deleted_at is null and a.state in ('BOOKED','CHECKED_IN','IN_CONSULT')) then
      return '{"state":"duplicate"}';
    end if;
    if (select count(*) from ocais_private.booking_reservations r
      where r.state in ('reserved','reconcile') and r.initiator=actor_id)>=3 or
      (select count(*) from ocais_private.booking_reservations r
      where r.state in ('reserved','reconcile') and r.beneficiary=beneficiary_id)>=3 then return '{"state":"quota"}'; end if;
    policy:=(capacity->>'policyVersionId')::uuid;
    deadline:=make_interval(mins=>coalesce((select b.minutes from ocais_private.booking_windows b where b.hospital_id=hospital),5));
    insert into ocais_private.booking_reservations(initiator,beneficiary,family_id,hospital_id,doctor_id,assignment_id,service_date,
      lane,expires_at,amount_paise,policy_id)
    values(actor_id,beneficiary_id,family,hospital,doctor,staff_assignment,period_date,lane_value,
      current_time_at+deadline,case when lane_value='general' then 2000 else 0 end,policy)
    returning * into claim;
    perform ocais_private.booking_event(claim.id,'Reserved',actor_id);
  elsif op in ('confirm','walkin_confirm') then
    if claim.state='confirmed' then return ocais_private.booking_receipt(claim); end if;
    if op='walkin_confirm' and denial is not null then return denial; end if;
    if op='confirm' and not (
      exists(select from ocais_private.booking_synthetic_keys k
        where k.digest=extensions.digest(p_input->>'fixtureKey','sha256') and k.expires_at>clock_timestamp())
      and exists(select from ocais_private.booking_checkout_evidence e where e.reservation_id=claim.id
        and e.amount_paise=claim.amount_paise and e.currency=claim.currency)
    ) then
      if claim.state='expired' then return ocais_private.booking_receipt(claim); end if;
      return '{"state":"payment_pending"}';
    end if;
    if claim.state<>'reserved' or claim.expires_at<=clock_timestamp() or claim.service_date is distinct from period_date or denial is not null then
      if op='walkin_confirm' then return ocais_private.booking_receipt(claim); end if;
      if claim.state in ('reserved','expired','cancelled') then
        update ocais_private.booking_reservations r set state='reconcile' where r.id=claim.id returning * into claim;
        perform ocais_private.booking_event(claim.id,'ReconciliationRequired',actor_id);
      end if;
    else
      insert into ocais_private.booking_days values(hospital,doctor,period_date,0,false) on conflict do nothing;
      update ocais_private.booking_days d set last_token=d.last_token+1
        where d.hospital_id=hospital and d.doctor_id=doctor and d.service_date=period_date and not d.quarantined
        returning d.last_token into max_token;
      if max_token is null then return '{"state":"review_required"}'; end if;
      update ocais_private.booking_reservations r set state='confirmed' where r.id=claim.id;
      insert into public.appointments(hospital_id,doctor_id,patient_id,slot_date,token_number,source,booking_reservation_id,is_walk_in)
        values(hospital,doctor,beneficiary_id,period_date,max_token,'queue_booking',claim.id,claim.lane='walkin')
        returning id into allocated;
      update ocais_private.booking_reservations r set appointment_id=allocated where r.id=claim.id returning * into claim;
      perform ocais_private.booking_event(claim.id,'Waiting',actor_id);
    end if;
  elsif op='disrupt' then
    if claim.state<>'confirmed' then return null; end if;
    if claim.disruption_at is null then
      update ocais_private.booking_reservations r set disruption_at=clock_timestamp()
        where r.id=claim.id returning * into claim;
      perform ocais_private.booking_event(claim.id,'HospitalDisruption',actor_id);
    end if;
  else
    if p_input->'acknowledged' is distinct from 'true'::jsonb then return null; end if;
    if op='cancel' and claim.state='confirmed' and claim.disruption_at is null then
      update ocais_private.booking_reservations r set state='cancelled' where r.id=claim.id returning * into claim;
      update public.appointments a set state='CANCELLED' where a.id=claim.appointment_id and a.state='BOOKED';
      if not found then raise exception 'Appointment is no longer eligible for cancellation'; end if;
      perform ocais_private.booking_event(claim.id,'VoluntaryCancelled',actor_id);
    elsif op='release' and claim.state='reserved' and not exists(
      select from ocais_private.booking_checkout_evidence e where e.reservation_id=claim.id) then
      update ocais_private.booking_reservations r set state='cancelled' where r.id=claim.id returning * into claim;
      perform ocais_private.booking_event(claim.id,'Released',actor_id);
    elsif claim.state not in ('cancelled','expired') then return null;
    end if;
  end if;

  returned:=ocais_private.booking_receipt(claim);
  insert into ocais_private.booking_commands(actor,request_id,fingerprint,reservation,result)
    values(actor_id,requested,fingerprint,claim.id,returned);
  return returned;
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;

create function public.phase7e_synthetic_checkout(p_actor text,p_reservation uuid,p_fixture_key text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid;
  claim ocais_private.booking_reservations;
begin
  if not coalesce(p_fixture_key ~ '^[a-f0-9]{64}$',false) or not exists(
    select from ocais_private.booking_synthetic_keys k where k.digest=extensions.digest(p_fixture_key,'sha256')
      and k.expires_at>clock_timestamp()) then return false; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  actor_id:=ocais_private.phase7d_patient_owner(p_actor,true);
  if actor_id is null then return false; end if;
  select * into claim from ocais_private.booking_reservations r where r.id=p_reservation
    and r.initiator=actor_id and r.lane='general' for update;
  if not found or (claim.family_id is not null and
    not ocais_private.phase7d_booking_allowed(actor_id,claim.family_id)) then return false; end if;
  if claim.state='confirmed' then return true; end if;
  insert into ocais_private.booking_checkout_evidence(reservation_id,environment,amount_paise,currency)
    values(claim.id,'synthetic',2000,'INR') on conflict(reservation_id) do nothing;
  if found then perform ocais_private.booking_event(claim.id,'SyntheticEvidence',actor_id); end if;
  return true;
end $$;

revoke all on function ocais_private.booking_record_token(),ocais_private.booking_guard_visit(),ocais_private.booking_guard_payment(),
  ocais_private.booking_capacity(uuid,uuid,date),ocais_private.booking_event(uuid,text,uuid),
  ocais_private.booking_receipt(ocais_private.booking_reservations),ocais_private.booking_lock()
  from public,anon,authenticated,service_role;
revoke all on function public.phase7e_booking(text,jsonb),public.phase7e_synthetic_checkout(text,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.phase7e_booking(text,jsonb),public.phase7e_synthetic_checkout(text,uuid,text)
  to service_role;

-- Share booking claims with the existing signed Hospital and Patient availability projections.
create or replace function ocais_private.phase7d_availability(p_assignment uuid,p_date date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  assignment ocais_private.staff_assignments;
  membership public.staff_memberships;
  hospital public.hospitals;
  policy ocais_private.staff_policy_versions;
  target_day date;
  local_now timestamp;
  period_start timestamptz;
  period_end timestamptz;
  opening_at timestamptz;
  cutoff_at timestamptz;
  attendance_present boolean;
  leave_pending boolean;
  leave_approved boolean;
  booking_stop boolean;
  active_break boolean;
  has_period boolean;
  committed integer:=0;
  used_walkin integer:=0;
  evaluated_at timestamptz:=clock_timestamp();
  protected_count integer;
  reasons text[]:='{}';
  booking_allowed boolean:=true;
  entry_allowed boolean:=true;
  schedule_row record;
begin
  select * into assignment from ocais_private.staff_assignments where id=p_assignment and active;
  if not found then return null; end if;
  select * into membership from public.staff_memberships where id=assignment.membership_id and revoked_at is null;
  if not found then return null; end if;
  select * into hospital from public.hospitals where id=assignment.hospital_id and deleted_at is null;
  if hospital.id is null or not ocais_private.branch_live(hospital.id) then return null; end if;
  select * into policy from ocais_private.staff_policy_versions
  where hospital_id=hospital.id and superseded_at is null
    and (assignment_id=assignment.id or assignment_id is null)
  order by assignment_id nulls last limit 1;
  if not found then return null; end if;
  local_now:=evaluated_at at time zone hospital.timezone;
  target_day:=coalesce(p_date,local_now::date);
  if target_day<local_now::date then return null; end if;

  select * into schedule_row from ocais_private.staff_schedule_periods p
  where p.hospital_id=hospital.id and p.assignment_id=assignment.id and p.active
    and p.effective_from<=target_day and (p.effective_to is null or p.effective_to>=target_day)
    and extract(isodow from target_day)::smallint=any(p.weekdays)
    and not exists(select from ocais_private.staff_schedule_exceptions e
      where e.hospital_id=hospital.id and e.exception_date=target_day and e.active and e.closed
        and (e.assignment_id is null or e.assignment_id=assignment.id))
  order by case when target_day=local_now::date and
    evaluated_at>=greatest(target_day::timestamp at time zone hospital.timezone,
      ((target_day+p.starts_at) at time zone hospital.timezone)-policy.opening_lead_minutes*interval '1 minute')
    and evaluated_at<least((target_day+p.ends_at) at time zone hospital.timezone,
      (target_day+hospital.closing_time::time) at time zone hospital.timezone)-policy.booking_cutoff_minutes*interval '1 minute'
    then 0 else 1 end,p.starts_at,p.created_at desc limit 1;
  has_period:=schedule_row.id is not null;
  if has_period then
    period_start:=(target_day+schedule_row.starts_at) at time zone hospital.timezone;
    period_end:=(target_day+schedule_row.ends_at) at time zone hospital.timezone;
    opening_at:=greatest((target_day::timestamp) at time zone hospital.timezone,
      period_start-policy.opening_lead_minutes*interval '1 minute');
    cutoff_at:=least(period_end,(target_day+hospital.closing_time::time) at time zone hospital.timezone)
      -policy.booking_cutoff_minutes*interval '1 minute';
  end if;

  select exists(select from ocais_private.staff_attendance_records ar
    where ar.hospital_id=hospital.id and ar.staff_id=membership.staff_id and ar.work_date=target_day
      and ar.superseded_at is null and ar.status='present'
      and (ar.assignment_id is null or ar.assignment_id=assignment.id)) into attendance_present;
  select exists(select from ocais_private.staff_leave_requests l
    where l.hospital_id=hospital.id and l.staff_id=membership.staff_id and l.state='pending'
      and target_day between l.starts_on and l.ends_on) into leave_pending;
  select exists(select from ocais_private.staff_leave_requests l
    where l.hospital_id=hospital.id and l.staff_id=membership.staff_id and l.state='approved'
      and target_day between l.starts_on and l.ends_on) into leave_approved;
  select exists(select from ocais_private.staff_restrictions r
    where r.hospital_id=hospital.id and r.active and r.kind='booking_stop'
      and (r.assignment_id is null or r.assignment_id=assignment.id)
      and r.starts_at<=evaluated_at and (r.ends_at is null or r.ends_at>evaluated_at))
    into booking_stop;
  select exists(select from ocais_private.staff_restrictions r
    where r.hospital_id=hospital.id and r.active and r.kind='break'
      and (r.assignment_id is null or r.assignment_id=assignment.id)
      and r.starts_at<=evaluated_at and (r.ends_at is null or r.ends_at>evaluated_at))
    into active_break;

  if not has_period then reasons:=array_append(reasons,'outside_schedule'); end if;
  if target_day>local_now::date then reasons:=array_append(reasons,'not_same_day'); end if;
  if not attendance_present then reasons:=array_append(reasons,'presence_unverified'); end if;
  if leave_pending then reasons:=array_append(reasons,'pending_leave'); end if;
  if leave_approved then reasons:=array_append(reasons,'approved_leave'); end if;
  if booking_stop then reasons:=array_append(reasons,'booking_stop'); end if;
  if active_break then reasons:=array_append(reasons,'break'); end if;
  if has_period and target_day=local_now::date and
    (evaluated_at<opening_at or
      not ocais_private.phase7c_before_boundary(evaluated_at,cutoff_at)) then
    reasons:=array_append(reasons,'outside_opening_window');
  end if;
  booking_allowed:=cardinality(reasons)=0;
  if active_break or not has_period or target_day>local_now::date
    or leave_pending or leave_approved or not attendance_present then entry_allowed:=false; end if;

  select c.committed,c.walkin into committed,used_walkin
  from public.staff_role_grants g
  cross join lateral ocais_private.booking_capacity(hospital.id,g.doctor_id,target_day) c
  where g.id=assignment.grant_id;
  protected_count:=ceil(policy.max_visits*policy.walkin_percent::numeric/100);
  if committed>=policy.max_visits then booking_allowed:=false; reasons:=array_append(reasons,'capacity_full'); end if;
  return jsonb_build_object(
    'asOf',evaluated_at,'date',target_day,'assignmentId',assignment.id,
    'policyRevision',policy.revision,'policyVersionId',policy.id,
    'allowed',jsonb_strip_nulls(jsonb_build_object('booking',booking_allowed,'entry',entry_allowed)),
    'reasons',to_jsonb(reasons),'freshness','fresh',
    'remaining',jsonb_build_object(
      'total',greatest(policy.max_visits-committed,0),'protectedPool',protected_count,
      'protectedUsed',used_walkin,'general',greatest(policy.max_visits-committed-greatest(protected_count-used_walkin,0),0)),
    'boundaries',jsonb_strip_nulls(jsonb_build_object(
      'opening',opening_at,'cutoff',cutoff_at,'periodEnd',period_end,
      'bookedUntil',case when booking_allowed then cutoff_at end)),
    'inputs',jsonb_build_object(
      'maxVisits',policy.max_visits,'cutoffMinutes',policy.booking_cutoff_minutes,
      'walkinPercent',policy.walkin_percent,'durationMinutes',policy.consultation_duration_minutes,
      'attendanceVerified',attendance_present,'leavePending',leave_pending,
      'leaveApproved',leave_approved,'bookingStop',booking_stop,'activeBreak',active_break)
  );
end $$;
