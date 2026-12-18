-- Phase 7F. Operational desk identities and evidence are separate from patient accounts.
create table ocais_private.desk_subjects (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id),
  full_name text not null check(length(full_name) between 2 and 120),
  age smallint not null check(age between 0 and 130),
  registered_by uuid not null,
  consent_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  unique(id,hospital_id)
);
create index desk_subject_match on ocais_private.desk_subjects(hospital_id,lower(full_name),age);
create table ocais_private.desk_consents (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id),
  owner uuid not null references public.patients(id),
  beneficiary uuid not null references public.patients(id),
  family_id uuid references ocais_private.patient_family(id),
  granted_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
alter table ocais_private.booking_reservations alter column beneficiary drop not null,
  add column desk_subject_id uuid,
  add column desk_consent_id uuid references ocais_private.desk_consents(id),
  drop constraint booking_reservations_check,
  add constraint booking_price check(amount_paise in (0,2000)
    and (desk_subject_id is not null or desk_consent_id is not null
      or (lane='general' and amount_paise=2000) or (lane='walkin' and amount_paise=0))),
  add constraint booking_subject check(num_nonnulls(beneficiary,desk_subject_id)=1),
  add foreign key(desk_subject_id,hospital_id) references ocais_private.desk_subjects(id,hospital_id);
create unique index booking_desk_demand on ocais_private.booking_reservations(desk_subject_id,hospital_id,doctor_id,service_date)
  where desk_subject_id is not null and state in ('reserved','confirmed');
alter table public.appointments alter column patient_id drop not null,
  add column desk_subject_id uuid,
  add constraint appointment_subject check(num_nonnulls(patient_id,desk_subject_id)=1
    and (desk_subject_id is null or booking_reservation_id is not null)),
  add foreign key(desk_subject_id,hospital_id) references ocais_private.desk_subjects(id,hospital_id);

create table ocais_private.desk_slips (
  appointment_id uuid primary key references public.appointments(id),
  reference uuid not null unique default gen_random_uuid(),
  issued_at timestamptz not null default clock_timestamp()
);
create table ocais_private.desk_arrivals (
  appointment_id uuid primary key references public.appointments(id),
  hospital_id uuid not null references public.hospitals(id),
  actor uuid not null,
  method text not null check(method in ('manual','station')),
  arrived_at timestamptz not null default clock_timestamp()
);
create table ocais_private.desk_arrival_issuers (
  nonce_hash text primary key references public.qr_nonces(nonce_hash) on delete cascade,
  patient_id uuid not null references public.patients(id)
);
create table ocais_private.desk_links (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id),
  claimant uuid not null references public.patients(id),
  hospital_id uuid not null references public.hospitals(id),
  state text not null default 'pending' check(state in ('pending','evidenced','approved','rejected','conflicting','associated','revoked')),
  evidenced_by uuid,
  reviewed_by uuid,
  associated_by uuid,
  created_at timestamptz not null default clock_timestamp(),
  unique(appointment_id,claimant)
);
create unique index desk_active_link on ocais_private.desk_links(appointment_id) where state in ('approved','associated');
create table ocais_private.desk_events (
  id bigint generated always as identity primary key,
  hospital_id uuid not null references public.hospitals(id),
  actor uuid not null,
  resource uuid not null,
  action text not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create table ocais_private.desk_cash_hospitals (
  hospital_id uuid primary key references public.hospitals(id),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create table ocais_private.desk_cash_collectors (
  hospital_id uuid not null references public.hospitals(id),
  actor uuid not null references public.staff_accounts(id),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  primary key(hospital_id,actor)
);
create table ocais_private.desk_payment_intents (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id),
  actor uuid not null,
  reservation_id uuid unique references ocais_private.booking_reservations(id),
  upgrade_visit_id uuid unique references public.appointments(id),
  method text check(method in ('online','cash')),
  state text not null default 'ready' check(state in ('ready','pending','no_debit','verified_fixture','reconcile')),
  expires_at timestamptz not null,
  amount_paise integer not null default 2000 check(amount_paise=2000),
  currency text not null default 'INR' check(currency='INR'),
  check(num_nonnulls(reservation_id,upgrade_visit_id)=1)
);
do $$
declare name text;
begin
  foreach name in array array['desk_subjects','desk_consents','desk_slips','desk_arrivals','desk_links',
    'desk_arrival_issuers','desk_events','desk_cash_hospitals','desk_cash_collectors','desk_payment_intents'] loop
    execute format('alter table ocais_private.%I enable row level security',name);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',name);
  end loop;
end $$;

create function ocais_private.desk_consent_valid(c ocais_private.desk_consents)
returns boolean language sql stable set search_path='' as $$
  select coalesce(c.id is not null and c.revoked_at is null and c.expires_at>statement_timestamp()
    and exists(select from public.patients p where p.id=c.beneficiary and p.deleted_at is null)
    and exists(select from public.patients p where p.id=c.owner and p.deleted_at is null and p.user_id is not null)
    and not exists(select from ocais_private.patient_recovery_cases r where r.patient_id in(c.owner,c.beneficiary) and r.holds)
    and (c.family_id is null and c.owner=c.beneficiary or exists(
      select from ocais_private.patient_family f where f.id=c.family_id and f.beneficiary=c.beneficiary
        and ocais_private.phase7d_booking_allowed(c.owner,c.family_id))),false)
$$;

create function ocais_private.desk_fixture(p_key text)
returns boolean language sql stable set search_path='' as $$
  select coalesce(p_key ~ '^[a-f0-9]{64}$',false) and exists(
    select from ocais_private.booking_synthetic_keys k where k.digest=extensions.digest(p_key,'sha256')
      and k.expires_at>statement_timestamp())
$$;

create function ocais_private.desk_unlinked_visit(a public.appointments)
returns boolean language sql stable set search_path='' as $$
  select a.deleted_at is null and (a.desk_subject_id is not null or (a.booking_reservation_id is null and a.is_walk_in
    and a.family_member_id is null and exists(select from public.patients p where p.id=a.patient_id
      and p.user_id is null and p.deleted_at is null)
    and not exists(select from ocais_private.patient_family f where f.beneficiary=a.patient_id and f.revoked_at is null)))
$$;

create function ocais_private.desk_visit_allowed(a public.appointments,p_patient uuid)
returns boolean language sql stable set search_path='' as $$
  select coalesce(a.patient_id=p_patient and a.family_member_id is null,false) or (ocais_private.desk_unlinked_visit(a) and exists(
    select from ocais_private.desk_links l where l.appointment_id=a.id and l.state='associated' and l.claimant=p_patient))
  or exists(select from ocais_private.booking_reservations r join ocais_private.desk_consents c on c.id=r.desk_consent_id
    where r.appointment_id=a.id and c.owner=p_patient and c.family_id is not null and ocais_private.desk_consent_valid(c))
$$;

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
    and not (
      new.state='CANCELLED' and old.state='BOOKED'
      and (to_jsonb(old)-array['state','updated_at']) is not distinct from (to_jsonb(new)-array['state','updated_at'])
      and exists(select from ocais_private.booking_reservations r
        where r.id=old.booking_reservation_id and r.state='cancelled')
    ) then raise insufficient_privilege using message='Use governed booking transition'; end if;
  return new;
end $$;
-- The Phase 7E allocator has one implementation for all lanes. Only the desk command may opt into desk scope.
create function ocais_private.booking_run(p_actor text,p_input jsonb,p_desk boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  op text:=p_input->>'action';
  actor_id uuid;
  staff jsonb;
  beneficiary_id uuid;
  family uuid;
  desk_subject uuid;
  consent ocais_private.desk_consents;
  fee integer;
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
  if p_desk is distinct from (op in ('walkin_reserve','walkin_confirm')) then return null; end if;
  if op in ('walkin_reserve','walkin_confirm','disrupt','reservation_policy') then
    staff:=ocais_private.phase7c_context(p_actor,false);
    if staff->>'kind' is distinct from 'staff' or staff->>'role' not in ('admin','receptionist') then return null; end if;
    actor_id:=(staff->>'actorId')::uuid;
    lane_value:=case when p_desk and p_input->'physical' is distinct from 'true'::jsonb then 'general' else 'walkin' end;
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
        from (select * from ocais_private.booking_reservations b where b.lane='general' and b.initiator=actor_id and b.desk_subject_id is null
          and (b.family_id is null or ocais_private.phase7d_booking_allowed(actor_id,b.family_id))
          order by b.created_at desc limit 100) r),'[]'::jsonb),
      'legacy',coalesce((select jsonb_agg(jsonb_build_object('appointmentId',a.id,'hospital',h.name,
        'doctor',d.full_name,'serviceDate',a.slot_date,'token',a.token_number,'state',lower(a.state::text))
        order by a.slot_date desc) from (
          select * from public.appointments a where a.deleted_at is null
            and ((a.booking_reservation_id is null and ocais_private.desk_visit_allowed(a,actor_id))
              or (a.booking_reservation_id is not null and ocais_private.desk_visit_allowed(a,actor_id)
                and exists(select from ocais_private.booking_reservations r where r.id=a.booking_reservation_id
                  and (r.desk_subject_id is not null or r.desk_consent_id is not null)))) order by a.slot_date desc limit 100) a
        join public.hospitals h on h.id=a.hospital_id join public.doctors d on d.id=a.doctor_id),'[]'::jsonb),
      'beneficiaries',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'fullName',f.full_name) order by f.full_name)
        from ocais_private.patient_family f where f.owner=actor_id
          and ocais_private.phase7d_booking_allowed(actor_id,f.id)),'[]'::jsonb));
  end if;

  requested:=(p_input->>'request')::uuid;
  if requested is null then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  if staff is not null then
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
    if p_desk then
      if staff->>'hospitalId' is distinct from hospital::text or staff->>'role'<>'receptionist'
        or (lane_value='walkin' and p_input->'physicallyPresent' is distinct from 'true'::jsonb)
        or num_nonnulls(p_input->>'subjectId',p_input->>'consentId')<>1 then return null; end if;
      desk_subject:=(p_input->>'subjectId')::uuid;
      if desk_subject is not null then
        if not exists(select from ocais_private.desk_subjects d where d.id=desk_subject and d.hospital_id=hospital
            and d.revoked_at is null) then return null; end if;
      else
        select * into consent from ocais_private.desk_consents c where c.id=(p_input->>'consentId')::uuid
          and c.hospital_id=hospital;
        if not ocais_private.desk_consent_valid(consent) then return null; end if;
        beneficiary_id:=consent.beneficiary;
      end if;
      fee:=case when p_input->'paid'='true'::jsonb then 2000 else 0 end;
    elsif family is null then
      beneficiary_id:=actor_id;
    else
      select f.beneficiary into beneficiary_id from ocais_private.patient_family f where f.id=family
        and ocais_private.phase7d_booking_allowed(actor_id,f.id);
    end if;
    if desk_subject is null and not exists(select from public.patients p where p.id=beneficiary_id and p.deleted_at is null) then return null; end if;
  elsif op in ('confirm','walkin_confirm','cancel','release','disrupt') then
    select * into claim from ocais_private.booking_reservations r where r.id=(p_input->>'id')::uuid for update;
    if not found then return null; end if;
    if op='disrupt' then
      if staff->>'hospitalId' is distinct from claim.hospital_id::text then return null; end if;
    elsif p_desk then
      if staff->>'role'<>'receptionist' or staff->>'hospitalId' is distinct from claim.hospital_id::text
        or claim.initiator<>actor_id or num_nonnulls(claim.desk_subject_id,claim.desk_consent_id)<>1 then return null; end if;
      if claim.desk_consent_id is not null then
        select * into consent from ocais_private.desk_consents c where c.id=claim.desk_consent_id;
        if not ocais_private.desk_consent_valid(consent) then return null; end if;
      elsif not exists(select from ocais_private.desk_subjects d where d.id=claim.desk_subject_id
        and d.hospital_id=claim.hospital_id and d.revoked_at is null) then return null; end if;
      desk_subject:=claim.desk_subject_id;
    elsif num_nonnulls(claim.desk_subject_id,claim.desk_consent_id)<>0 or claim.initiator<>actor_id or claim.lane<>'general' or (claim.family_id is not null and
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
    update ocais_private.booking_reservations r set state=case when exists(
      select from ocais_private.desk_payment_intents i where i.reservation_id=r.id and i.state in ('pending','reconcile')
    ) then 'reconcile' else 'expired' end
      where r.state='reserved' and r.expires_at<=current_time_at
        and (r.initiator=actor_id or r.beneficiary=beneficiary_id or r.desk_subject_id=desk_subject or
             (r.hospital_id=hospital and r.doctor_id=doctor))
      returning *
  loop
    perform ocais_private.booking_event(expired.id,
      case when expired.state='reconcile' then 'ReconciliationRequired' else 'Expired' end,actor_id);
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
    if exists(select from ocais_private.booking_reservations r where (r.beneficiary=beneficiary_id or r.desk_subject_id=desk_subject
        or exists(select from ocais_private.desk_links l where l.appointment_id=r.appointment_id and l.state='associated'
          and l.claimant=beneficiary_id))
        and r.hospital_id=hospital
        and r.doctor_id=doctor and r.service_date=period_date and r.state in ('reserved','confirmed','reconcile'))
      or exists(select from public.appointments a where a.patient_id=beneficiary_id and a.hospital_id=hospital
        and a.doctor_id=doctor and a.slot_date=period_date and a.booking_reservation_id is null
        and a.deleted_at is null and a.state in ('BOOKED','CHECKED_IN','IN_CONSULT')) then
      return '{"state":"duplicate"}';
    end if;
    if (not p_desk or fee=2000) and ((select count(*) from ocais_private.booking_reservations r
      where r.state in ('reserved','reconcile') and r.initiator=actor_id)>=3 or
      (select count(*) from ocais_private.booking_reservations r
      where r.state in ('reserved','reconcile') and (r.beneficiary=beneficiary_id or r.desk_subject_id=desk_subject))>=3) then return '{"state":"quota"}'; end if;
    policy:=(capacity->>'policyVersionId')::uuid;
    deadline:=make_interval(mins=>coalesce((select b.minutes from ocais_private.booking_windows b where b.hospital_id=hospital),5));
    insert into ocais_private.booking_reservations(initiator,beneficiary,family_id,hospital_id,doctor_id,assignment_id,service_date,
      lane,expires_at,amount_paise,policy_id,desk_subject_id,desk_consent_id)
    values(actor_id,beneficiary_id,family,hospital,doctor,staff_assignment,period_date,lane_value,
      current_time_at+deadline,coalesce(fee,case when lane_value='general' then 2000 else 0 end),policy,desk_subject,consent.id)
    returning * into claim;
    perform ocais_private.booking_event(claim.id,'Reserved',actor_id);
  elsif op in ('confirm','walkin_confirm') then
    if claim.state='confirmed' then return ocais_private.booking_receipt(claim); end if;
    if op='walkin_confirm' and claim.amount_paise=0 and denial is not null then return denial; end if;
    if claim.amount_paise=2000 and not (
      exists(select from ocais_private.booking_synthetic_keys k
        where k.digest=extensions.digest(p_input->>'fixtureKey','sha256') and k.expires_at>clock_timestamp())
      and exists(select from ocais_private.booking_checkout_evidence e where e.reservation_id=claim.id
        and e.amount_paise=claim.amount_paise and e.currency=claim.currency)
    ) then
      if claim.state='expired' then return ocais_private.booking_receipt(claim); end if;
      return '{"state":"payment_pending"}';
    end if;
    if claim.state<>'reserved' or claim.expires_at<=clock_timestamp() or claim.service_date is distinct from period_date or denial is not null then
      if claim.amount_paise=0 then return ocais_private.booking_receipt(claim); end if;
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
      insert into public.appointments(hospital_id,doctor_id,patient_id,slot_date,token_number,source,booking_reservation_id,is_walk_in,desk_subject_id)
        values(hospital,doctor,beneficiary_id,period_date,max_token,'queue_booking',claim.id,claim.lane='walkin',desk_subject)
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

create or replace function public.phase7e_booking(p_actor text,p_input jsonb)
returns jsonb language sql security definer set search_path='' as $$
  select ocais_private.booking_run(p_actor,p_input,false)
$$;

create function ocais_private.desk_arrive(p_visit uuid,p_hospital uuid,p_actor uuid,p_method text)
returns jsonb language plpgsql set search_path='' as $$
declare
  a public.appointments;
  proof ocais_private.desk_arrivals;
begin
  select v.* into a from public.appointments v join public.hospitals h on h.id=v.hospital_id and h.deleted_at is null
    where v.id=p_visit and v.hospital_id=p_hospital and v.deleted_at is null and v.state in ('BOOKED','CHECKED_IN')
      and v.slot_date=(clock_timestamp() at time zone h.timezone)::date
      and not exists(select from ocais_private.booking_reservations r where r.id=v.booking_reservation_id
        and (r.state<>'confirmed' or r.disruption_at is not null))
    for update of v;
  if not found then return null; end if;
  insert into ocais_private.desk_arrivals(appointment_id,hospital_id,actor,method)
    values(a.id,p_hospital,p_actor,p_method) on conflict(appointment_id) do nothing returning * into proof;
  if found then
    insert into ocais_private.desk_events(hospital_id,actor,resource,action) values(p_hospital,p_actor,a.id,'ArrivalRecorded');
  else
    select * into proof from ocais_private.desk_arrivals where appointment_id=a.id;
  end if;
  return jsonb_build_object('state','arrived','token',a.token_number,'arrivedAt',proof.arrived_at,'method',proof.method);
end $$;

-- Shared nonce ledger and lease authorization, with evidence recorded in the same transaction.
create or replace function public.verify_station_identifier(p_device_id uuid,p_credential text,p_identifier text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  station ocais_private.station_leases;
  n public.qr_nonces;
  answer jsonb;
begin
  if not coalesce(p_identifier ~ '^[a-f0-9]{64}$',false) then return null; end if;
  perform ocais_private.lock_administrator_guard();
  station:=ocais_private.authorize_station(p_device_id,p_credential,'SCAN');
  if station.device_id is null then return null; end if;
  select v.* into n from public.qr_nonces v join public.appointments a on a.id=v.appointment_id
    where v.nonce_hash=encode(extensions.digest(p_identifier,'sha256'),'hex') and v.purpose='station'
      and not v.consumed and v.expires_at>clock_timestamp()
      and a.hospital_id=station.hospital_id and a.doctor_id=station.doctor_id
      and not exists(select from ocais_private.desk_arrival_issuers issuer where issuer.nonce_hash=v.nonce_hash
        and (not ocais_private.desk_visit_allowed(a,issuer.patient_id) or exists(select from ocais_private.patient_recovery_cases r
          where r.patient_id=issuer.patient_id and r.holds)))
    for update of a;
  if not found then return null; end if;
  perform 1 from public.qr_nonces v where v.nonce_hash=n.nonce_hash and not v.consumed and v.expires_at>clock_timestamp() for update;
  if not found or station.expires_at<=clock_timestamp() then return null; end if;
  answer:=ocais_private.desk_arrive(n.appointment_id,station.hospital_id,station.device_id,'station');
  if answer is null then return null; end if;
  update public.qr_nonces set consumed=true,consumed_at=clock_timestamp() where nonce_hash=n.nonce_hash;
  insert into public.audit_logs(hospital_id,role,action,entity_type,entity_id)
    values(station.hospital_id,'scan','device_qr_verified','authentication',station.device_id);
  return jsonb_build_object('verified',true,'tokenNumber',answer->'token','arrivedAt',answer->'arrivedAt');
end $$;

create function public.phase7f_desk(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  op text:=p_input->>'action';
  staff jsonb;
  actor_id uuid;
  hospital uuid;
  rid uuid;
  target uuid;
  name text;
  years integer;
  digest bytea;
  prior ocais_private.booking_commands;
  claim ocais_private.booking_reservations;
  intent ocais_private.desk_payment_intents;
  visit public.appointments;
  link ocais_private.desk_links;
  inner_input jsonb;
  reservation_result jsonb;
  result jsonb;
  physical boolean;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or op is null then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  staff:=ocais_private.phase7c_context(p_actor,false);
  if staff->>'kind' is distinct from 'staff' or staff->>'role' not in ('admin','receptionist') then return null; end if;
  actor_id:=(staff->>'actorId')::uuid;
  hospital:=(staff->>'hospitalId')::uuid;
  if actor_id is null or hospital is null then return null; end if;
  if op='read' then
    return jsonb_build_object(
      'doctors',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) order by d.name)
        from ocais_private.phase7d_doctors() d
        where d.hospital_id=hospital),'[]'::jsonb),
      'visits',coalesce((select jsonb_agg(to_jsonb(q) order by q.doctor,q.token) from (
        select a.id,a.token_number as token,d.full_name as doctor,lower(a.state::text) as state,
          (r.disruption_at is not null) as disrupted, v.arrived_at as "arrivedAt",v.method,
          (r.amount_paise=0 and a.state='BOOKED' and r.disruption_at is null) as "upgradeEligible"
        from public.appointments a join public.hospitals h on h.id=a.hospital_id
        join public.doctors d on d.id=a.doctor_id
        left join ocais_private.booking_reservations r on r.appointment_id=a.id
        left join ocais_private.desk_arrivals v on v.appointment_id=a.id
        where a.hospital_id=hospital and a.deleted_at is null and a.slot_date=(clock_timestamp() at time zone h.timezone)::date
        order by d.full_name,a.token_number limit 500
      ) q),'[]'::jsonb),
      'claims',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'doctor',d.full_name,
        'expiresAt',r.expires_at,'state',i.state) order by r.created_at desc) from ocais_private.booking_reservations r
        join ocais_private.desk_payment_intents i on i.reservation_id=r.id join public.doctors d on d.id=r.doctor_id
        left join ocais_private.desk_consents c on c.id=r.desk_consent_id
        where r.hospital_id=hospital and r.initiator=actor_id and r.state in ('reserved','expired','reconcile')
          and (c.id is null or ocais_private.desk_consent_valid(c))
          and (r.expires_at>clock_timestamp() or i.state in ('pending','reconcile'))),'[]'::jsonb),
      'links',coalesce((select jsonb_agg(to_jsonb(q) order by q."createdAt") from (
        select l.id,l.state,a.token_number as token,l.created_at as "createdAt"
        from ocais_private.desk_links l join public.appointments a on a.id=l.appointment_id
        where l.hospital_id=hospital order by l.created_at desc limit 100
      ) q),'[]'::jsonb));
  end if;
  if staff->>'role'<>'receptionist' and op not in ('review','associate','revoke_association','slip','link_details') then return null; end if;
  if op='lookup' then
    if p_input->>'subjectId' is not null then
      return (select jsonb_build_object('state','available','id',d.id,'fullName',d.full_name)
        from ocais_private.desk_subjects d where d.hospital_id=hospital and d.id=(p_input->>'subjectId')::uuid
          and d.revoked_at is null);
    end if;
    return (select jsonb_build_object('state','available','id',c.id,'fullName',p.full_name)
      from ocais_private.desk_consents c join public.patients p on p.id=c.beneficiary
      where c.hospital_id=hospital and c.id=(p_input->>'consentId')::uuid and ocais_private.desk_consent_valid(c));
  end if;

  if op='link_details' then
    select jsonb_build_object('state',l.state,'id',l.id,'claimantName',p.full_name,
      'registeredName',coalesce(d.full_name,legacy.full_name)) into result
    from ocais_private.desk_links l join public.appointments a on a.id=l.appointment_id and a.hospital_id=l.hospital_id
    join public.patients p on p.id=l.claimant and p.deleted_at is null
    left join ocais_private.desk_subjects d on d.id=a.desk_subject_id and d.hospital_id=l.hospital_id
    left join public.patients legacy on legacy.id=a.patient_id
    where l.id=(p_input->>'linkId')::uuid and l.hospital_id=hospital and l.state in ('pending','evidenced','approved')
      and ocais_private.desk_unlinked_visit(a);
    if result is not null then
      insert into ocais_private.desk_events(hospital_id,actor,resource,action)
        values(hospital,actor_id,(p_input->>'linkId')::uuid,'LinkEvidenceViewed');
    end if;
    return result;
  end if;

  if (op in ('pay_online','test_capture','test_no_debit','cash_confirm','upgrade')
    or op='book' and p_input->'paid'='true'::jsonb) and not ocais_private.desk_fixture(p_input->>'fixtureKey') then
    return null;
  end if;
  rid:=(p_input->>'request')::uuid;
  if rid is null then return null; end if;
  digest:=extensions.digest(('7f-desk:'||(p_input-'fixtureKey')::text),'sha256');
  select * into prior from ocais_private.booking_commands where actor=actor_id and request_id=rid;
  if found then
    if prior.fingerprint<>digest then return null; end if;
    -- Result replay remains scoped to the currently selected branch.
    if prior.result->>'hospitalId' is distinct from hospital::text then return null; end if;
    if p_input->>'consentId' is not null and not exists(select from ocais_private.desk_consents c
      where c.id=(p_input->>'consentId')::uuid and ocais_private.desk_consent_valid(c)) then return null; end if;
    if p_input->>'reservationId' is not null and exists(select from ocais_private.booking_reservations r
      join ocais_private.desk_consents c on c.id=r.desk_consent_id where r.id=(p_input->>'reservationId')::uuid
        and not ocais_private.desk_consent_valid(c)) then return null; end if;
    return prior.result;
  end if;

  if op='register' then
    name:=btrim(regexp_replace(p_input->>'fullName','\s+',' ','g'));
    years:=(p_input->>'age')::integer;
    if p_input->'consent' is distinct from 'true'::jsonb or name is null or length(name) not between 2 and 120
      or years is null or years not between 0 and 130 then return null; end if;
    if exists(select from ocais_private.desk_subjects d where d.hospital_id=hospital and lower(d.full_name)=lower(name) and d.age=years) then
      return '{"state":"review_required"}';
    end if;
    insert into ocais_private.desk_subjects(hospital_id,full_name,age,registered_by)
      values(hospital,name,years,actor_id) returning id into target;
    result:=jsonb_build_object('state','registered','id',target);
  elsif op='book' then
    physical:=p_input->'physical'='true'::jsonb;
    if jsonb_typeof(p_input->'physical') is distinct from 'boolean' then return null; end if;
    inner_input:=jsonb_build_object('action','walkin_reserve','request',md5(rid::text||':reserve')::uuid,'hospitalId',hospital,
      'doctorId',p_input->'doctorId','physical',physical,'physicallyPresent',p_input->'present',
      'subjectId',p_input->'subjectId','consentId',p_input->'consentId','paid',p_input->'paid');
    reservation_result:=ocais_private.booking_run(p_actor,inner_input,true);
    if reservation_result->>'state'='reserved' then
      target:=(reservation_result->>'id')::uuid;
      if p_input->'paid'='true'::jsonb then
        insert into ocais_private.desk_payment_intents(hospital_id,actor,reservation_id,expires_at)
          values(hospital,actor_id,target,(reservation_result->>'expiresAt')::timestamptz) on conflict(reservation_id) do nothing;
        result:=reservation_result;
      else
        result:=ocais_private.booking_run(p_actor,jsonb_build_object('action','walkin_confirm',
          'request',md5(rid::text||':confirm')::uuid,'id',target),true);
        if result->>'state' is distinct from 'confirmed' then
          update ocais_private.booking_reservations set state='cancelled' where id=target and state='reserved';
          if found then perform ocais_private.booking_event(target,'Released',actor_id); end if;
        end if;
      end if;
    else
      result:=reservation_result;
    end if;
  elsif op in ('payment_status','pay_online','cash_confirm','test_capture','test_no_debit') then
    if num_nonnulls(p_input->>'reservationId',p_input->>'visitId')<>1 then return null; end if;
    select * into intent from ocais_private.desk_payment_intents i where i.hospital_id=hospital and i.actor=actor_id
      and (i.reservation_id=(p_input->>'reservationId')::uuid or i.upgrade_visit_id=(p_input->>'visitId')::uuid)
      for update;
    if not found then return null; end if;
    target:=intent.id;
    if intent.reservation_id is not null then
      select * into claim from ocais_private.booking_reservations where id=intent.reservation_id for update;
      if claim.desk_consent_id is not null and not exists(select from ocais_private.desk_consents c where c.id=claim.desk_consent_id
        and ocais_private.desk_consent_valid(c)) then return null; end if;
    end if;
    if op='payment_status' then
      return jsonb_build_object('state',intent.state,'id',target,'method',intent.method,'expiresAt',intent.expires_at,
        'booking',case when claim.id is not null then ocais_private.booking_receipt(claim) end);
    end if;
    if intent.state='verified_fixture' then
      if claim.appointment_id is not null then return ocais_private.booking_receipt(claim); end if;
      return jsonb_build_object('state','upgrade_pending_entitlement','id',target,'appointmentId',intent.upgrade_visit_id);
    end if;
    if intent.state='reconcile' then return '{"state":"reconcile"}'; end if;
    if op='pay_online' then
      if intent.expires_at<=clock_timestamp() then return '{"state":"reconcile"}'; end if;
      update ocais_private.desk_payment_intents set method='online',state='pending' where id=target;
      result:=jsonb_build_object('state','pending','id',target,'expiresAt',intent.expires_at,'synthetic',true);
    elsif op='test_no_debit' then
      if intent.method is distinct from 'online' or intent.state<>'pending' then return null; end if;
      update ocais_private.desk_payment_intents set state='no_debit' where id=target;
      if claim.id is not null and claim.expires_at<=clock_timestamp() then
        update ocais_private.booking_reservations set state='expired' where id=claim.id and state in ('reserved','reconcile');
        if found then perform ocais_private.booking_event(claim.id,'NoDebitCleared',actor_id); end if;
      end if;
      result:=jsonb_build_object('state','no_debit','id',target);
    else
      if op='cash_confirm' then
        if intent.state not in ('ready','no_debit') or intent.expires_at<=clock_timestamp()
          or p_input->'cashReceived' is distinct from 'true'::jsonb then return null; end if;
        perform 1 from ocais_private.desk_cash_hospitals h join ocais_private.desk_cash_collectors i on i.hospital_id=h.hospital_id
          where h.hospital_id=hospital and i.actor=actor_id and h.revoked_at is null and i.revoked_at is null
            and least(h.expires_at,i.expires_at)>clock_timestamp() for share of h,i;
        if not found then return null; end if;
      elsif intent.state<>'pending' or intent.method is distinct from 'online' then return null; end if;
      if claim.id is not null then
        insert into ocais_private.booking_checkout_evidence(reservation_id,environment,amount_paise,currency)
          values(claim.id,'synthetic',2000,'INR') on conflict(reservation_id) do nothing;
        result:=ocais_private.booking_run(p_actor,jsonb_build_object('action','walkin_confirm',
          'request',md5(rid::text||':payment')::uuid,'id',claim.id,'fixtureKey',p_input->>'fixtureKey'),true);
      elsif intent.expires_at>clock_timestamp() and exists(select from public.appointments a
        join ocais_private.booking_reservations r on r.appointment_id=a.id where a.id=intent.upgrade_visit_id
          and a.deleted_at is null and a.state='BOOKED' and r.disruption_at is null) then
        result:=jsonb_build_object('state','upgrade_pending_entitlement','id',target,'appointmentId',intent.upgrade_visit_id);
      end if;
      if result->>'state' not in ('confirmed','upgrade_pending_entitlement') or result is null then
        result:=jsonb_build_object('state','reconcile','id',target);
      end if;
      update ocais_private.desk_payment_intents set method=case when op='cash_confirm' then 'cash' else 'online' end,
        state=case when result->>'state'='reconcile' then 'reconcile' else 'verified_fixture' end where id=target;
      result:=result||'{"synthetic":true}'::jsonb;
    end if;
  elsif op in ('manual_arrival','slip','upgrade') then
    target:=(p_input->>'visitId')::uuid;
    select * into visit from public.appointments a where a.id=target and a.hospital_id=hospital
      and a.deleted_at is null for update;
    if not found then return null; end if;
    if op='manual_arrival' then
      if p_input->'present' is distinct from 'true'::jsonb then return null; end if;
      result:=ocais_private.desk_arrive(visit.id,hospital,actor_id,'manual');
    elsif op='slip' then
      if coalesce(p_input->>'format','') not in ('58','80','paper') then return null; end if;
      insert into ocais_private.desk_slips(appointment_id) values(visit.id) on conflict do nothing;
      select jsonb_build_object('state','issued','reference',s.reference,'token',visit.token_number,
        'doctor',d.full_name,'hospital',h.name,'serviceDate',visit.slot_date,'format',p_input->>'format') into result
      from ocais_private.desk_slips s join public.hospitals h on h.id=hospital
        join public.doctors d on d.id=visit.doctor_id where s.appointment_id=visit.id;
    else
      if p_input->'consent' is distinct from 'true'::jsonb
        or visit.state<>'BOOKED' or not exists(
        select from ocais_private.booking_reservations r where r.appointment_id=visit.id and r.amount_paise=0
          and r.state='confirmed' and r.disruption_at is null) then return null; end if;
      insert into ocais_private.desk_payment_intents(hospital_id,actor,upgrade_visit_id,expires_at)
        values(hospital,actor_id,visit.id,clock_timestamp()+interval '5 minutes') on conflict(upgrade_visit_id) do nothing;
      select * into intent from ocais_private.desk_payment_intents where upgrade_visit_id=visit.id and actor=actor_id;
      if not found then return null; end if;
      result:=jsonb_build_object('state',intent.state,'id',intent.id,'appointmentId',visit.id,'expiresAt',intent.expires_at);
    end if;
  elsif op in ('evidence','review','associate','revoke_association') then
    target:=(p_input->>'linkId')::uuid;
    select * into link from ocais_private.desk_links l where l.id=target and l.hospital_id=hospital for update;
    if not found or link.appointment_id is null then return null; end if;
    if op='evidence' and link.state='pending' and p_input->'inPersonVerified'='true'::jsonb
      and p_input->'ownershipVerified'='true'::jsonb then
      update ocais_private.desk_links set state='evidenced',evidenced_by=actor_id where id=target returning * into link;
    elsif op='review' and link.state='evidenced' and actor_id<>link.evidenced_by
      and p_input->>'decision' in ('approved','rejected','conflicting') then
      if p_input->>'decision'='approved' and exists(select from ocais_private.desk_links other
        where other.appointment_id=link.appointment_id and other.id<>link.id and other.state in ('evidenced','approved','associated')) then
        update ocais_private.desk_links set state='conflicting',reviewed_by=actor_id where id=target returning * into link;
      else
        update ocais_private.desk_links set state=p_input->>'decision',reviewed_by=actor_id where id=target returning * into link;
      end if;
    elsif op='associate' and link.state='approved' and staff->>'role'='admin'
      and actor_id not in (link.evidenced_by,link.reviewed_by)
      and exists(select from public.appointments a where a.id=link.appointment_id and a.hospital_id=hospital
        and ocais_private.desk_unlinked_visit(a))
      and not exists(select from ocais_private.desk_links other where other.appointment_id=link.appointment_id
        and other.id<>link.id and other.state in ('evidenced','associated'))
      and exists(select from public.patients p where p.id=link.claimant and p.user_id is not null and p.deleted_at is null)
      and not exists(select from ocais_private.patient_recovery_cases r where r.patient_id=link.claimant and r.holds) then
      update ocais_private.desk_links set state='associated',associated_by=actor_id where id=target returning * into link;
    elsif op='revoke_association' and link.state='associated' and staff->>'role'='admin' then
      update ocais_private.desk_links set state='revoked' where id=target returning * into link;
    else return null;
    end if;
    result:=jsonb_build_object('state',link.state,'id',link.id);
  end if;
  if result is null then return null; end if;
  result:=result||jsonb_build_object('hospitalId',hospital);
  insert into ocais_private.booking_commands(actor,request_id,fingerprint,result) values(actor_id,rid,digest,result);
  insert into ocais_private.desk_events(hospital_id,actor,resource,action) values(hospital,actor_id,coalesce(target,rid),op);
  return result;
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;

-- A submitted locator produces the same acknowledgement even when it identifies no eligible visit.
alter table ocais_private.desk_links alter column appointment_id drop not null,
  add column submitted_reference uuid,
  add unique(hospital_id,claimant,submitted_reference);
create function public.phase7f_patient(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  op text:=p_input->>'action';
  actor_id uuid;
  rid uuid;
  hospital uuid;
  target uuid;
  fam uuid;
  beneficiary_id uuid;
  ref uuid;
  digest bytea;
  prior ocais_private.booking_commands;
  result jsonb;
  token text;
  deadline timestamptz;
begin
  if jsonb_typeof(p_input) is distinct from 'object' then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  actor_id:=ocais_private.phase7d_patient_owner(p_actor,true);
  if actor_id is null then return null; end if;
  if op='read' then
    return jsonb_build_object(
      'hospitals',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'name',h.name) order by h.name)
        from ocais_private.phase7d_hospitals() h),'[]'::jsonb),
      'family',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.full_name) order by f.full_name)
        from ocais_private.patient_family f where ocais_private.phase7d_booking_allowed(actor_id,f.id)),'[]'::jsonb),
      'consents',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'hospital',h.name,'expiresAt',c.expires_at))
        from ocais_private.desk_consents c join public.hospitals h on h.id=c.hospital_id
        where c.owner=actor_id and ocais_private.desk_consent_valid(c)),'[]'::jsonb),
      'links',coalesce((select jsonb_agg(to_jsonb(q) order by q."createdAt" desc) from (
        select l.id,case when l.state='evidenced' then 'pending' else l.state end as state,l.created_at as "createdAt"
        from ocais_private.desk_links l where l.claimant=actor_id order by l.created_at desc limit 100
      ) q),'[]'::jsonb));
  end if;
  rid:=(p_input->>'request')::uuid;
  if rid is null then return null; end if;
  digest:=extensions.digest(('7f-patient:'||p_input::text),'sha256');
  if op<>'arrival_identifier' then
    select * into prior from ocais_private.booking_commands where actor=actor_id and request_id=rid;
    if found then
      if prior.fingerprint<>digest then return null; end if;
      return prior.result;
    end if;
  end if;
  if op in ('grant','link') then
    hospital:=(p_input->>'hospitalId')::uuid;
    if not exists(select from ocais_private.phase7d_hospitals() h where h.id=hospital) then return null; end if;
  end if;
  if op='grant' then
    if p_input->'consent' is distinct from 'true'::jsonb then return null; end if;
    fam:=(p_input->>'familyId')::uuid;
    if fam is null then
      beneficiary_id:=actor_id;
    else
      select f.beneficiary into beneficiary_id from ocais_private.patient_family f
        where f.id=fam and ocais_private.phase7d_booking_allowed(actor_id,f.id);
    end if;
    if beneficiary_id is null then return null; end if;
    deadline:=clock_timestamp()+interval '30 minutes';
    insert into ocais_private.desk_consents(hospital_id,owner,beneficiary,family_id,expires_at)
      values(hospital,actor_id,beneficiary_id,fam,deadline) returning id into target;
    result:=jsonb_build_object('state','granted','id',target,'expiresAt',deadline);
  elsif op='revoke' then
    target:=(p_input->>'id')::uuid;
    update ocais_private.desk_consents c set revoked_at=coalesce(c.revoked_at,clock_timestamp())
      where c.id=target and c.owner=actor_id returning hospital_id into hospital;
    if not found then return null; end if;
    result:=jsonb_build_object('state','revoked','id',target);
  elsif op='link' then
    ref:=(p_input->>'reference')::uuid;
    if ref is null then return null; end if;
    select a.id into target from ocais_private.desk_slips s join public.appointments a on a.id=s.appointment_id
      where s.reference=ref and a.hospital_id=hospital and ocais_private.desk_unlinked_visit(a);
    if target is not null and exists(select from ocais_private.desk_links l where l.appointment_id=target and l.claimant=actor_id) then
      select id into target from ocais_private.desk_links l where l.appointment_id=target and l.claimant=actor_id;
    else
      insert into ocais_private.desk_links(appointment_id,claimant,hospital_id,submitted_reference)
        values(target,actor_id,hospital,ref) on conflict(hospital_id,claimant,submitted_reference)
        do update set submitted_reference=excluded.submitted_reference returning id into target;
    end if;
    result:=jsonb_build_object('state','submitted','id',target);
  elsif op='arrival_identifier' then
    select a.id into target from public.appointments a join public.hospitals h on h.id=a.hospital_id
      where a.id=(p_input->>'visitId')::uuid and a.deleted_at is null and a.state='BOOKED'
        and a.slot_date=(clock_timestamp() at time zone h.timezone)::date
        and ocais_private.desk_visit_allowed(a,actor_id)
        and not exists(select from ocais_private.desk_arrivals d where d.appointment_id=a.id)
      for update of a;
    if not found then return null; end if;
    update public.qr_nonces n set expires_at=clock_timestamp() where n.appointment_id=target and n.purpose='station'
      and not n.consumed and n.expires_at>clock_timestamp();
    token:=encode(extensions.gen_random_bytes(32),'hex');
    deadline:=clock_timestamp()+interval '5 minutes';
    insert into public.qr_nonces(nonce_hash,appointment_id,expires_at,purpose)
      values(encode(extensions.digest(token,'sha256'),'hex'),target,deadline,'station');
    insert into ocais_private.desk_arrival_issuers(nonce_hash,patient_id)
      values(encode(extensions.digest(token,'sha256'),'hex'),actor_id);
    return jsonb_build_object('state','issued','identifier',token,'expiresAt',deadline);
  else return null;
  end if;
  insert into ocais_private.booking_commands(actor,request_id,fingerprint,result) values(actor_id,rid,digest,result);
  insert into ocais_private.desk_events(hospital_id,actor,resource,action) values(hospital,actor_id,target,op);
  return result;
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;

revoke all on function ocais_private.desk_consent_valid(ocais_private.desk_consents),ocais_private.desk_fixture(text),
  ocais_private.desk_unlinked_visit(public.appointments),ocais_private.desk_visit_allowed(public.appointments,uuid),ocais_private.desk_arrive(uuid,uuid,uuid,text),
  ocais_private.booking_run(text,jsonb,boolean),public.phase7f_patient(text,jsonb),public.phase7f_desk(text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.phase7f_patient(text,jsonb),public.phase7f_desk(text,jsonb) to service_role;
