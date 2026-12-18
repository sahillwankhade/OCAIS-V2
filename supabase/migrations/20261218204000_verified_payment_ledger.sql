-- Phase 7I. Provider-independent local financial authority.
create table ocais_private.payment_intents (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id),
  payer uuid not null,
  payer_role text not null check(payer_role in ('patient','receptionist')),
  beneficiary uuid references public.patients(id),
  desk_subject uuid,
  reservation_id uuid unique references ocais_private.booking_reservations(id),
  upgrade_visit_id uuid unique references public.appointments(id),
  amount_paise bigint not null default 2000 check(amount_paise=2000),
  currency text not null default 'INR' check(currency='INR'),
  merchant text not null,
  environment text not null check(environment in ('synthetic','live')),
  fixture_digest bytea,
  expires_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  check(num_nonnulls(reservation_id,upgrade_visit_id)=1),
  check(num_nonnulls(beneficiary,desk_subject)=1),
  check((environment='synthetic')=(fixture_digest is not null))
);
create table ocais_private.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references ocais_private.payment_intents(id),
  attempt_no integer not null check(attempt_no>0),
  method text not null check(method in ('upi','qr','link','cash')),
  provider text not null,
  merchant text not null,
  environment text not null,
  order_ref text,
  state text not null check(state in ('pending','uncertain','failed','no_debit','captured','reconcile')),
  created_at timestamptz not null default clock_timestamp(),
  unique(intent_id,attempt_no),
  unique(provider,merchant,environment,order_ref)
);
create unique index payment_active_attempt on ocais_private.payment_attempts(intent_id)
  where state in ('pending','uncertain');
create table ocais_private.payment_tasks (
  attempt_id uuid primary key references ocais_private.payment_attempts(id),
  request_ref uuid not null unique,
  state text not null check(state in ('queued','ready','uncertain')),
  created_at timestamptz not null default clock_timestamp()
);
create table ocais_private.payment_inbox (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  merchant text not null,
  environment text not null,
  event_ref text not null,
  digest bytea not null,
  attempt_id uuid references ocais_private.payment_attempts(id),
  disposition text not null,
  received_at timestamptz not null default clock_timestamp(),
  unique(provider,merchant,environment,event_ref,digest)
);
create table ocais_private.payment_captures (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references ocais_private.payment_attempts(id),
  provider text not null,
  merchant text not null,
  environment text not null,
  payment_ref text not null,
  amount_paise bigint not null check(amount_paise>0),
  currency text not null check(currency='INR'),
  inbox_id uuid unique references ocais_private.payment_inbox(id),
  received_at timestamptz not null default clock_timestamp(),
  unique(provider,merchant,environment,payment_ref)
);
create table ocais_private.payment_unmatched (
  id uuid primary key default gen_random_uuid(),
  inbox_id uuid not null unique references ocais_private.payment_inbox(id),
  payment_ref text not null unique,
  order_ref text not null,
  amount_paise bigint not null check(amount_paise>0),
  received_at timestamptz not null default clock_timestamp()
);
create table ocais_private.finance_journals (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid references public.hospitals(id),
  source_id uuid not null,
  purpose text not null,
  occurred_at timestamptz not null default clock_timestamp(),
  writer_xid xid8 not null default pg_current_xact_id(),
  unique(source_id,purpose),
  check(hospital_id is not null or purpose='unmatched_capture')
);
create table ocais_private.finance_postings (
  journal_id uuid not null references ocais_private.finance_journals(id),
  line integer not null check(line>0),
  account text not null check(account in ('provider_clearing','unapplied','cash_due','service_proceeds','bank','refund_payable','fees','tax')),
  debit bigint not null default 0 check(debit>=0),
  credit bigint not null default 0 check(credit>=0),
  currency text not null default 'INR' check(currency='INR'),
  primary key(journal_id,line),
  check((debit>0)<>(credit>0))
);
create table ocais_private.payment_fulfilments (
  intent_id uuid primary key references ocais_private.payment_intents(id),
  capture_id uuid not null unique references ocais_private.payment_captures(id),
  appointment_id uuid not null unique references public.appointments(id),
  committed_at timestamptz not null default clock_timestamp(),
  receipt_id uuid not null unique default gen_random_uuid(),
  receipt jsonb not null,
  receipt_digest bytea generated always as (extensions.digest(receipt::text,'sha256')) stored
);
create table ocais_private.payment_entitlements (
  appointment_id uuid primary key references public.appointments(id),
  intent_id uuid not null unique references ocais_private.payment_fulfilments(intent_id),
  activated_at timestamptz not null default clock_timestamp()
);
create table ocais_private.payment_cases (
  id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references ocais_private.payment_intents(id),
  evidence_id uuid,
  category text not null,
  evidence_note text check(length(evidence_note) between 1 and 250),
  opened_by uuid,
  assigned_to uuid,
  assigned_at timestamptz,
  status text not null default 'open' check(status in ('open','reviewed','closed')),
  created_at timestamptz not null default clock_timestamp(),
  unique(intent_id,evidence_id,category)
);
create table ocais_private.payment_case_actions (
  request_id uuid primary key,
  case_id uuid not null references ocais_private.payment_cases(id),
  operator uuid not null,
  action text not null check(action in ('open','assign')),
  occurred_at timestamptz not null default clock_timestamp()
);
create table ocais_private.payment_receipt_access (
  id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references ocais_private.payment_fulfilments(intent_id),
  actor uuid not null,
  accessed_at timestamptz not null default clock_timestamp()
);

create function ocais_private.finance_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise insufficient_privilege using message='Financial history is immutable'; end $$;
create function ocais_private.finance_balanced() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid; n integer; net numeric;
begin
  if tg_table_name='finance_journals' then target:=new.id; else target:=new.journal_id; end if;
  select count(*),coalesce(sum(p.debit)-sum(p.credit),0) into n,net from ocais_private.finance_postings p where p.journal_id=target;
  if n<2 or net<>0 then raise check_violation using message='Unbalanced or empty financial journal'; end if;
  return null;
end $$;
create constraint trigger finance_journal_balance after insert on ocais_private.finance_journals deferrable initially deferred
  for each row execute function ocais_private.finance_balanced();
create constraint trigger finance_posting_balance after insert on ocais_private.finance_postings deferrable initially deferred
  for each row execute function ocais_private.finance_balanced();

do $$
declare n text;
begin
  foreach n in array array['payment_intents','payment_attempts','payment_tasks','payment_inbox','payment_captures',
    'payment_unmatched','finance_journals','finance_postings','payment_fulfilments','payment_entitlements','payment_cases','payment_case_actions','payment_receipt_access'] loop
    execute format('alter table ocais_private.%I enable row level security',n);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',n);
  end loop;
  foreach n in array array['payment_intents','payment_inbox','payment_captures','payment_unmatched','finance_journals','finance_postings',
    'payment_fulfilments','payment_entitlements','payment_case_actions','payment_receipt_access'] loop
    execute format('create trigger financial_history_immutable before update or delete on ocais_private.%I for each row execute function ocais_private.finance_immutable()',n);
  end loop;
end $$;

create function ocais_private.finance_post(p_hospital uuid,p_source uuid,p_purpose text,p_debit text,p_credit text,p_amount bigint)
returns void language plpgsql set search_path='' as $$
declare journal uuid;
begin
  insert into ocais_private.finance_journals(hospital_id,source_id,purpose) values(p_hospital,p_source,p_purpose) returning id into journal;
  insert into ocais_private.finance_postings(journal_id,line,account,debit,credit)
    values(journal,1,p_debit,p_amount,0),(journal,2,p_credit,0,p_amount);
end $$;

create function ocais_private.payment_fixture(p_key text) returns boolean language sql stable set search_path='' as $$
  select coalesce(p_key ~ '^[a-f0-9]{64}$' and exists(select from ocais_private.booking_synthetic_keys k
    where k.digest=extensions.digest(p_key,'sha256') and k.expires_at>statement_timestamp()),false)
$$;

create function ocais_private.payment_snapshot(i ocais_private.payment_intents)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',i.id,'amountPaise',i.amount_paise,'currency',i.currency,
    'state',case when f.intent_id is not null then 'confirmed' when a.state='reconcile' then 'reconcile' when i.expires_at<=statement_timestamp() then 'expired' else coalesce(a.state,'ready') end,
    'attemptId',a.id,'method',a.method,'orderRef',a.order_ref,'expiresAt',i.expires_at,
    'appointmentId',f.appointment_id,'receipt',f.receipt)
  from (select 1) anchor left join lateral (select * from ocais_private.payment_attempts a
    where a.intent_id=i.id order by a.attempt_no desc limit 1) a on true
  left join ocais_private.payment_fulfilments f on f.intent_id=i.id
$$;

-- Capture evidence precedes this helper. The allocator remains shared with the booking authority.
create function ocais_private.payment_allocate(r ocais_private.booking_reservations)
returns uuid language plpgsql set search_path='' as $$
declare allocated uuid; token integer; now_at timestamptz:=clock_timestamp();
begin
  if r.state<>'reserved' or r.expires_at<=now_at or r.disruption_at is not null
    or not exists(select from public.hospitals h where h.id=r.hospital_id
      and h.deleted_at is null and r.service_date=(now_at at time zone h.timezone)::date)
    or not exists(select from ocais_private.phase7d_doctors() d where d.hospital_id=r.hospital_id and d.id=r.doctor_id and d.assignment_id=r.assignment_id)
    or exists(select from ocais_private.patient_recovery_cases c where c.patient_id=r.beneficiary and c.holds)
    or r.family_id is not null and not ocais_private.phase7d_booking_allowed(r.initiator,r.family_id) and r.desk_consent_id is null
    or r.beneficiary is not null and not exists(select from public.patients p where p.id=r.beneficiary and p.deleted_at is null)
    or r.desk_consent_id is not null and not exists(select from ocais_private.desk_consents c where c.id=r.desk_consent_id and ocais_private.desk_consent_valid(c))
    or r.desk_subject_id is not null and not exists(select from ocais_private.desk_subjects d where d.id=r.desk_subject_id and d.hospital_id=r.hospital_id and d.revoked_at is null)
    or exists(select from ocais_private.booking_days d where d.hospital_id=r.hospital_id and d.doctor_id=r.doctor_id
      and d.service_date=r.service_date and d.quarantined)
    or exists(select from jsonb_array_elements_text(ocais_private.phase7d_availability(r.assignment_id,r.service_date)->'reasons') e(reason)
      where reason<>'capacity_full')
    or ocais_private.phase7d_availability(r.assignment_id,r.service_date) is null then return null; end if;
  insert into ocais_private.booking_days values(r.hospital_id,r.doctor_id,r.service_date,0,false) on conflict do nothing;
  update ocais_private.booking_days d set last_token=d.last_token+1 where d.hospital_id=r.hospital_id
    and d.doctor_id=r.doctor_id and d.service_date=r.service_date and not d.quarantined returning last_token into token;
  if token is null then return null; end if;
  update ocais_private.booking_reservations set state='confirmed' where id=r.id;
  insert into public.appointments(hospital_id,doctor_id,patient_id,slot_date,token_number,source,booking_reservation_id,is_walk_in,desk_subject_id)
    values(r.hospital_id,r.doctor_id,r.beneficiary,r.service_date,token,'queue_booking',r.id,r.lane='walkin',r.desk_subject_id)
    returning id into allocated;
  update ocais_private.booking_reservations set appointment_id=allocated where id=r.id;
  perform ocais_private.booking_event(r.id,'Waiting',r.initiator);
  return allocated;
end $$;

create function ocais_private.payment_fulfil(i ocais_private.payment_intents,c ocais_private.payment_captures)
returns jsonb language plpgsql set search_path='' as $$
declare visit uuid; r ocais_private.booking_reservations; a public.appointments; method text; receipt uuid:=gen_random_uuid(); document jsonb;
begin
  select p.method into method from ocais_private.payment_attempts p where p.id=c.attempt_id;
  if c.amount_paise<>i.amount_paise or exists(select from ocais_private.payment_fulfilments f where f.intent_id=i.id)
    or i.expires_at<=clock_timestamp() then return null; end if;
  if i.reservation_id is not null then
    select * into r from ocais_private.booking_reservations where id=i.reservation_id for update;
    visit:=ocais_private.payment_allocate(r);
  else
    select * into a from public.appointments where id=i.upgrade_visit_id and hospital_id=i.hospital_id
      and deleted_at is null and state='BOOKED' for update;
    if found and exists(select from ocais_private.booking_reservations b where b.appointment_id=a.id
      and b.state='confirmed' and b.amount_paise=0 and b.disruption_at is null) then visit:=a.id; end if;
  end if;
  if visit is null then return null; end if;
  select * into a from public.appointments where id=visit;
  select jsonb_build_object('reference',receipt,'issuer','OCAIS','service','Paid booking and tracking service',
    'paidAt',clock_timestamp(),'localTime',clock_timestamp() at time zone h.timezone,'hospital',h.name,'appointmentId',visit,
    'token',a.token_number,'method',method,'amountPaise',i.amount_paise,'currency','INR',
    'taxTreatment','Applicable taxes included; classification pending approval',
    'collector',case when method='cash' then i.payer end,'environment',i.environment) into document
    from public.hospitals h where h.id=i.hospital_id;
  perform ocais_private.finance_post(i.hospital_id,c.id,'service_fulfilment',
    case when method='cash' then 'cash_due' else 'unapplied' end,'service_proceeds',i.amount_paise);
  insert into ocais_private.payment_fulfilments(intent_id,capture_id,appointment_id,receipt_id,receipt)
    values(i.id,c.id,visit,receipt,document);
  insert into ocais_private.payment_entitlements(appointment_id,intent_id) values(visit,i.id);
  if i.reservation_id is not null then perform ocais_private.booking_event(i.reservation_id,'PaymentFulfilled',i.payer); end if;
  return ocais_private.payment_snapshot(i);
end $$;

create function public.phase7i_payment(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  op text:=p_input->>'action';
  actor uuid;
  role text;
  staff jsonb;
  hospital uuid;
  r ocais_private.booking_reservations;
  a public.appointments;
  i ocais_private.payment_intents;
  attempt ocais_private.payment_attempts;
  capture ocais_private.payment_captures;
  method text:=p_input->>'method';
  fixture boolean:=ocais_private.payment_fixture(p_input->>'fixtureKey');
  result jsonb;
begin
  if jsonb_typeof(p_input) is distinct from 'object' then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  actor:=ocais_private.phase7d_patient_owner(p_actor,false);
  if actor is not null then role:='patient';
  else
    staff:=ocais_private.consultation_staff_context(p_actor);
    role:=staff->>'role'; actor:=(staff->>'actorId')::uuid; hospital:=(staff->>'hospitalId')::uuid;
    if staff->>'kind' is distinct from 'staff' or role not in ('admin','receptionist') then return null; end if;
  end if;
  if actor is null then return null; end if;
  if op='read' then
    return jsonb_build_object('payments',coalesce((select jsonb_agg(ocais_private.payment_snapshot(i) order by i.created_at desc)
      from ocais_private.payment_intents i where (role='patient' and i.payer=actor and i.payer_role=role)
        or role='receptionist' and i.hospital_id=hospital and i.payer=actor
        or role='admin' and i.hospital_id=hospital),'[]'::jsonb), 'hospitalBalancePaise',case when role='admin' then (select coalesce(sum(p.debit-p.credit),0) from ocais_private.finance_postings p join ocais_private.finance_journals j on j.id=p.journal_id where j.hospital_id=hospital and p.account='cash_due') end);
  end if;
  if op='start' then
    if not fixture or role='admin' or method not in ('upi','qr','link','cash') or method='cash' and role<>'receptionist' then return null; end if;
    if p_input->>'reservationId' is not null then
      select * into r from ocais_private.booking_reservations where id=(p_input->>'reservationId')::uuid and amount_paise=2000 for update;
      if not found or r.initiator<>actor or role='patient' and num_nonnulls(r.desk_subject_id,r.desk_consent_id)<>0
        or role='receptionist' and (r.hospital_id<>hospital or num_nonnulls(r.desk_subject_id,r.desk_consent_id)<>1)
        or r.desk_consent_id is not null and not exists(select from ocais_private.desk_consents c where c.id=r.desk_consent_id and ocais_private.desk_consent_valid(c))
        or role='patient' and r.family_id is not null and not ocais_private.phase7d_booking_allowed(actor,r.family_id) then return null; end if;
      select * into i from ocais_private.payment_intents where reservation_id=r.id;
      if i.id is null then
        if exists(select from ocais_private.desk_payment_intents d where d.reservation_id=r.id and d.state not in ('ready','no_debit'))
          or exists(select from ocais_private.booking_checkout_evidence e where e.reservation_id=r.id) then return null; end if;
        if r.state<>'reserved' or r.expires_at<=clock_timestamp() then return null; end if;
        insert into ocais_private.payment_intents(hospital_id,payer,payer_role,beneficiary,desk_subject,reservation_id,merchant,environment,fixture_digest,expires_at)
          values(r.hospital_id,actor,role,r.beneficiary,r.desk_subject_id,r.id,'ocais-local-fixture','synthetic',extensions.digest(p_input->>'fixtureKey','sha256'),r.expires_at) returning * into i;
      end if;
    elsif role='receptionist' and p_input->'consent'='true'::jsonb then
      select * into a from public.appointments where id=(p_input->>'visitId')::uuid and hospital_id=hospital and deleted_at is null for update;
      if not found then return null; end if;
      select * into i from ocais_private.payment_intents where upgrade_visit_id=a.id;
      if i.id is null then
        if exists(select from ocais_private.desk_payment_intents d where d.upgrade_visit_id=a.id and d.state not in ('ready','no_debit')) then return null; end if;
        if a.state<>'BOOKED' or not exists(select from ocais_private.booking_reservations b
          where b.appointment_id=a.id and b.amount_paise=0 and b.state='confirmed' and b.disruption_at is null)
          or exists(select from ocais_private.payment_entitlements e where e.appointment_id=a.id) then return null; end if;
        insert into ocais_private.payment_intents(hospital_id,payer,payer_role,beneficiary,desk_subject,upgrade_visit_id,merchant,environment,fixture_digest,expires_at)
          values(hospital,actor,role,a.patient_id,a.desk_subject_id,a.id,'ocais-local-fixture','synthetic',extensions.digest(p_input->>'fixtureKey','sha256'),clock_timestamp()+interval '5 minutes') returning * into i;
      end if;
    else return null; end if;
    if i.payer<>actor or i.payer_role<>role or i.fixture_digest is distinct from extensions.digest(p_input->>'fixtureKey','sha256') then return null; end if;
    if exists(select from ocais_private.payment_fulfilments f where f.intent_id=i.id) then return ocais_private.payment_snapshot(i); end if;
    select * into attempt from ocais_private.payment_attempts p where p.intent_id=i.id order by attempt_no desc limit 1;
    if exists(select from ocais_private.payment_attempts prior where prior.intent_id=i.id and prior.state in ('captured','reconcile')) or attempt.id is not null and attempt.state not in ('failed','no_debit') then return ocais_private.payment_snapshot(i); end if;
    if i.expires_at<=clock_timestamp() then return null; end if;
    insert into ocais_private.payment_attempts(intent_id,attempt_no,method,provider,merchant,environment,order_ref,state)
      values(i.id,coalesce(attempt.attempt_no,0)+1,method,case when method='cash' then 'cash' else 'razorpay' end,
        i.merchant,i.environment,case when method<>'cash' then 'synthetic_'||replace(gen_random_uuid()::text,'-','') end,'pending')
      returning * into attempt;
    insert into ocais_private.payment_tasks values(attempt.id,attempt.id,'queued',clock_timestamp());
    return ocais_private.payment_snapshot(i);
  end if;

  select * into i from ocais_private.payment_intents p
    where p.id=(p_input->>'intentId')::uuid
      or op='status' and p_input->>'intentId' is null and
        (p.reservation_id=(p_input->>'reservationId')::uuid and p_input->>'visitId' is null
          or p.upgrade_visit_id=(p_input->>'visitId')::uuid and p_input->>'reservationId' is null);
  if not found or not ((i.payer=actor and i.payer_role=role and (role='patient' or i.hospital_id=hospital))
      or role='admin' and i.hospital_id=hospital) then return null; end if;
  if op='status' then return ocais_private.payment_snapshot(i); end if;
  if op='order_ready' and fixture and i.fixture_digest=extensions.digest(p_input->>'fixtureKey','sha256')
    and i.payer=actor and i.payer_role=role then
    update ocais_private.payment_tasks t set state='ready' from ocais_private.payment_attempts p
      where t.attempt_id=p.id and p.intent_id=i.id and p.id=(p_input->>'attemptId')::uuid and p.order_ref is not null;
    return ocais_private.payment_snapshot(i);
  end if;
  if op='receipt' then
    select f.receipt into result from ocais_private.payment_fulfilments f where f.intent_id=i.id;
    if result is not null then insert into ocais_private.payment_receipt_access(intent_id,actor) values(i.id,actor); end if;
    return result;
  end if;
  if op='cash_confirm' and fixture and i.fixture_digest=extensions.digest(p_input->>'fixtureKey','sha256') and role='receptionist' and p_input->'cashReceived'='true'::jsonb then
    if exists(select from ocais_private.payment_fulfilments f where f.intent_id=i.id) then return ocais_private.payment_snapshot(i); end if;
    select * into attempt from ocais_private.payment_attempts p where p.intent_id=i.id order by attempt_no desc limit 1;
    if attempt.method is distinct from 'cash' or attempt.state<>'pending' or i.expires_at<=clock_timestamp()
      or exists(select from ocais_private.payment_attempts p where p.intent_id=i.id and p.method<>'cash' and p.state not in ('failed','no_debit'))
      or not exists(select from ocais_private.desk_cash_hospitals g where g.hospital_id=hospital and g.revoked_at is null and g.expires_at>clock_timestamp() for share)
      or not exists(select from ocais_private.desk_cash_collectors g where g.hospital_id=hospital and g.actor=actor and g.revoked_at is null and g.expires_at>clock_timestamp() for share)
    then return null; end if;
    insert into ocais_private.payment_captures(attempt_id,provider,merchant,environment,payment_ref,amount_paise,currency)
      values(attempt.id,'cash',i.merchant,i.environment,attempt.id::text,2000,'INR') returning * into capture;
    result:=ocais_private.payment_fulfil(i,capture);
    if result is null then
      perform ocais_private.finance_post(i.hospital_id,capture.id,'unapplied_cash','cash_due','unapplied',capture.amount_paise);
      insert into ocais_private.payment_cases(intent_id,evidence_id,category) values(i.id,capture.id,'unapplied_cash');
      update ocais_private.payment_attempts set state='reconcile' where id=attempt.id;
      return jsonb_build_object('state','reconcile');
    end if;
    update ocais_private.payment_attempts set state='captured' where id=attempt.id;
    return ocais_private.payment_snapshot(i);
  end if;
  return null;
exception when invalid_text_representation or numeric_value_out_of_range or check_violation then return null;
end $$;

-- Local signed callback boundary. Never accepts browser success claims as capture evidence.
create function public.phase7i_provider_event(p_body text,p_signature text,p_event_id text,p_fixture_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare payload jsonb; i ocais_private.payment_intents; a ocais_private.payment_attempts;
  inbox uuid; unmatched uuid; capture ocais_private.payment_captures; amount bigint; digest bytea; result jsonb;
begin
  if not ocais_private.payment_fixture(p_fixture_key) or length(p_body)>16384 or length(p_event_id) not between 1 and 128
    or p_signature is distinct from encode(extensions.hmac(p_body,p_fixture_key,'sha256'),'hex') then return null; end if;
  payload:=p_body::jsonb; digest:=extensions.digest(p_body,'sha256');
  perform ocais_private.lock_administrator_guard(); perform ocais_private.booking_lock();
  select * into a from ocais_private.payment_attempts where order_ref=payload->>'orderRef' and provider='razorpay';
  if not found then
    if payload->>'merchant' is distinct from 'ocais-local-fixture' or payload->>'environment' is distinct from 'synthetic'
      or payload->>'currency' is distinct from 'INR' or payload->>'status' is distinct from 'captured'
      or length(coalesce(payload->>'orderRef','')) not between 1 and 128
      or length(coalesce(payload->>'paymentRef','')) not between 1 and 128 then return null; end if;
    amount:=(payload->>'amountPaise')::bigint;
    if amount is null or amount<=0 then return null; end if;
    insert into ocais_private.payment_inbox(provider,merchant,environment,event_ref,digest,disposition)
      values('razorpay','ocais-local-fixture','synthetic',p_event_id,digest,'unmatched')
      on conflict do nothing returning id into inbox;
    if inbox is not null and not exists(select from ocais_private.payment_captures c
      where c.provider='razorpay' and c.merchant='ocais-local-fixture' and c.environment='synthetic' and c.payment_ref=payload->>'paymentRef') then
      insert into ocais_private.payment_unmatched(inbox_id,payment_ref,order_ref,amount_paise)
      values(inbox,payload->>'paymentRef',payload->>'orderRef',amount)
      on conflict(payment_ref) do nothing returning id into unmatched;
      if unmatched is not null then
        perform ocais_private.finance_post(null,unmatched,'unmatched_capture','provider_clearing','unapplied',amount);
      end if;
    end if;
    return jsonb_build_object('state','reconcile');
  end if;
  select * into i from ocais_private.payment_intents where id=a.intent_id;
  if i.fixture_digest is distinct from extensions.digest(p_fixture_key,'sha256') then return null; end if;
  if exists(select from ocais_private.payment_inbox e where e.provider='razorpay' and e.merchant=i.merchant and e.environment=i.environment
    and e.event_ref=p_event_id and e.digest=digest) then return ocais_private.payment_snapshot(i); end if;
  insert into ocais_private.payment_inbox(provider,merchant,environment,event_ref,digest,attempt_id,disposition)
    values('razorpay',i.merchant,i.environment,p_event_id,digest,a.id,
      case when payload->>'merchant' is distinct from i.merchant or payload->>'environment' is distinct from i.environment then 'mismatch' else 'verified' end)
    returning id into inbox;
  if payload->>'merchant' is distinct from i.merchant or payload->>'environment' is distinct from i.environment
    or payload->>'attemptId' is distinct from a.id::text or payload->>'currency' is distinct from 'INR'
    or exists(select from ocais_private.payment_inbox e where e.provider='razorpay' and e.merchant=i.merchant and e.environment=i.environment
      and e.event_ref=p_event_id and e.id<>inbox) then
    insert into ocais_private.payment_cases(intent_id,evidence_id,category) values(i.id,inbox,'provider_mismatch');
    return jsonb_build_object('state','reconcile');
  end if;
  if payload->>'status'='uncertain' then
    update ocais_private.payment_attempts set state='uncertain' where id=a.id and state='pending';
    return ocais_private.payment_snapshot(i);
  end if;
  if payload->>'status'='no_debit' then
    update ocais_private.payment_attempts set state='no_debit' where id=a.id and state in ('pending','uncertain');
    return ocais_private.payment_snapshot(i);
  end if;
  if payload->>'status'<>'captured' then return ocais_private.payment_snapshot(i); end if;
  amount:=(payload->>'amountPaise')::bigint;
  if amount is null or amount<=0 or length(coalesce(payload->>'paymentRef','')) not between 1 and 128 then return null; end if;
  if exists(select from ocais_private.payment_unmatched u where u.payment_ref=payload->>'paymentRef') then
    insert into ocais_private.payment_cases(intent_id,evidence_id,category) values(i.id,inbox,'unmatched_capture_conflict');
    return jsonb_build_object('state','reconcile');
  end if;
  select * into capture from ocais_private.payment_captures c where c.provider='razorpay' and c.merchant=i.merchant
    and c.environment=i.environment and c.payment_ref=payload->>'paymentRef';
  if found then
    if capture.attempt_id<>a.id or capture.amount_paise<>amount then
      insert into ocais_private.payment_cases(intent_id,evidence_id,category) values(i.id,inbox,'capture_conflict');
      return jsonb_build_object('state','reconcile');
    end if;
    return ocais_private.payment_snapshot(i);
  end if;
  insert into ocais_private.payment_captures(attempt_id,provider,merchant,environment,payment_ref,amount_paise,currency,inbox_id)
    values(a.id,'razorpay',i.merchant,i.environment,payload->>'paymentRef',amount,'INR',inbox) returning * into capture;
  perform ocais_private.finance_post(i.hospital_id,capture.id,'verified_capture','provider_clearing','unapplied',amount);
  result:=ocais_private.payment_fulfil(i,capture);
  if result is null then
    insert into ocais_private.payment_cases(intent_id,evidence_id,category) values(i.id,capture.id,'unapplied_capture');
    update ocais_private.payment_attempts set state='reconcile' where id=a.id and state<>'captured';
    return jsonb_build_object('state','reconcile');
  end if;
  update ocais_private.payment_attempts set state='captured' where id=a.id;
  return ocais_private.payment_snapshot(i);
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;

revoke all on function ocais_private.finance_immutable(),ocais_private.finance_balanced(),
  ocais_private.finance_post(uuid,uuid,text,text,text,bigint),ocais_private.payment_fixture(text),
  ocais_private.payment_snapshot(ocais_private.payment_intents),ocais_private.payment_allocate(ocais_private.booking_reservations),
  ocais_private.payment_fulfil(ocais_private.payment_intents,ocais_private.payment_captures),
  public.phase7i_payment(text,jsonb),public.phase7i_provider_event(text,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.phase7i_payment(text,jsonb),public.phase7i_provider_event(text,text,text,text) to service_role;

create or replace function ocais_private.booking_run(p_actor text,p_input jsonb,p_desk boolean)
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
      union all select from ocais_private.payment_intents i join ocais_private.payment_attempts a on a.intent_id=i.id
        where i.reservation_id=r.id and a.state in ('pending','uncertain','captured','reconcile')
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
    if claim.amount_paise=2000 and exists(select from ocais_private.payment_intents i where i.reservation_id=claim.id)
      then return '{"state":"payment_pending"}'; end if;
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
      allocated:=ocais_private.payment_allocate(claim);
      if allocated is null then return '{"state":"review_required"}'; end if;
      select * into claim from ocais_private.booking_reservations where id=claim.id;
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
      select from ocais_private.booking_checkout_evidence e where e.reservation_id=claim.id
      union all select from ocais_private.payment_intents i join ocais_private.payment_attempts a on a.intent_id=i.id
        where i.reservation_id=claim.id and a.state not in ('failed','no_debit')) then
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


create or replace function public.phase7h_patient_queue(p_actor text,p_fixture_key text)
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
    from public.appointments a
    join public.hospitals h on h.id=a.hospital_id and h.deleted_at is null
    join public.doctors d on d.id=a.doctor_id
    join ocais_private.phase7d_doctors() actor_doctor on actor_doctor.id=a.doctor_id and actor_doctor.hospital_id=a.hospital_id
    left join ocais_private.desk_arrivals v on v.appointment_id=a.id
    left join ocais_private.queue_travel_destinations destination on destination.hospital_id=a.hospital_id
    left join lateral ocais_private.consultation_queue_rows(a.hospital_id,a.doctor_id,actor_doctor.assignment_id,
      (now_at at time zone h.timezone)::date,now_at) q on q.id=a.id
    cross join lateral (select ocais_private.queue_estimate(a.hospital_id,a.doctor_id,actor_doctor.assignment_id,
      (now_at at time zone h.timezone)::date,now_at) as value) estimate
    left join lateral jsonb_array_elements(estimate.value->'rows') e(item) on e.item->>'id'=a.id::text
    where a.deleted_at is null and ocais_private.desk_visit_allowed(a,patient)
      and (exists(select from ocais_private.payment_entitlements e join ocais_private.payment_intents i on i.id=e.intent_id
          where e.appointment_id=a.id and (i.environment='live' or i.fixture_digest=extensions.digest(p_fixture_key,'sha256')
            and ocais_private.payment_fixture(p_fixture_key)))
        or exists(select from ocais_private.queue_test_entitlements t join ocais_private.booking_synthetic_keys k
          on k.digest=t.fixture_digest and k.expires_at>now_at where t.appointment_id=a.id and t.patient_id=patient
          and t.expires_at>now_at and t.fixture_digest=extensions.digest(p_fixture_key,'sha256')))
  ),'[]'::jsonb));
end $$;


-- Independent platform financial review. Existing verified-person and delegation proof remains authoritative.
alter table ocais_private.privileged_delegations drop constraint privileged_delegations_capability_check;
alter table ocais_private.privileged_delegations add constraint privileged_delegations_capability_check check (
  capability in ('request','review','execute','contain','appoint_request','appoint_review',
    'patient_recovery_request','patient_recovery_review','patient_history_request','patient_history_review',
    'branch_request','branch_review','branch_issue','staff_review','finance_read','finance_request','finance_review'));

create table ocais_private.finance_proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  capture_id uuid not null references ocais_private.payment_captures(id),
  hospital_id uuid not null references public.hospitals(id),
  kind text not null check(kind in ('settlement','remittance','refund')),
  reference text not null check(length(reference) between 1 and 128),
  amount_paise bigint not null check(amount_paise>0),
  evidence text not null check(length(evidence) between 1 and 250),
  requester uuid not null,
  requester_proof uuid[] not null,
  reviewer uuid,
  status text not null default 'pending' check(status in ('pending','approved','rejected','refund_unknown','refunded')),
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  unique(kind,reference)
);
create unique index finance_bank_reference on ocais_private.finance_proposals(reference) where kind in ('settlement','remittance');
create table ocais_private.finance_refund_results (
  proposal_id uuid primary key references ocais_private.finance_proposals(id),
  provider_ref text not null unique,
  evidence text not null check(length(evidence) between 1 and 250),
  verified_by uuid not null,
  verified_at timestamptz not null default clock_timestamp()
);
create table ocais_private.finance_reconciliation_runs (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  operator uuid not null,
  cursor uuid not null unique,
  snapshot jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);
alter table ocais_private.finance_proposals enable row level security;
alter table ocais_private.finance_refund_results enable row level security;
alter table ocais_private.finance_reconciliation_runs enable row level security;
revoke all on ocais_private.finance_proposals,ocais_private.finance_refund_results,ocais_private.finance_reconciliation_runs from public,anon,authenticated,service_role;
create trigger refund_history_immutable before update or delete on ocais_private.finance_refund_results for each row execute function ocais_private.finance_immutable();
create trigger reconciliation_history_immutable before update or delete on ocais_private.finance_reconciliation_runs for each row execute function ocais_private.finance_immutable();

create function ocais_private.finance_actor(p_actor text,p_capability text,p_write boolean) returns uuid[]
language plpgsql set search_path='' as $$
declare proof uuid[];
begin
  proof:=ocais_private.privileged_actor(ocais_private.privileged_native_session(p_actor),null,p_capability,p_write);
  if not ocais_private.branch_proof(proof,p_capability) then return null; end if;
  return proof;
end $$;

create function ocais_private.finance_summary(p_day date)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('day',p_day,'balances',coalesce((
    select jsonb_agg(jsonb_build_object('account',q.account,'opening',q.opening,'movements',q.movements,'closing',q.opening+q.movements))
    from (select p.account,coalesce(sum(p.debit-p.credit) filter(where j.occurred_at<(p_day::timestamp at time zone 'UTC')),0) opening,
      coalesce(sum(p.debit-p.credit) filter(where j.occurred_at>=(p_day::timestamp at time zone 'UTC')
        and j.occurred_at<((p_day+1)::timestamp at time zone 'UTC')),0) movements
      from ocais_private.finance_postings p join ocais_private.finance_journals j on j.id=p.journal_id group by p.account) q),'[]'::jsonb),
    'openCases',(select count(*) from ocais_private.payment_cases where status='open'),
    'unmatchedCaptures',(select count(*) from ocais_private.payment_unmatched),
    'captures',(select count(*) from ocais_private.payment_captures),
    'fulfilments',(select count(*) from ocais_private.payment_fulfilments))
$$;

create function public.phase7i_finance(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare op text:=p_input->>'action'; proof uuid[]; review uuid[]; proposal ocais_private.finance_proposals;
  capture ocais_private.payment_captures; i ocais_private.payment_intents; amount bigint;
  kind text:=p_input->>'kind'; allocation bigint; target uuid; snapshot jsonb; support ocais_private.payment_cases; case_action ocais_private.payment_case_actions;
begin
  perform ocais_private.lock_administrator_guard(); perform ocais_private.booking_lock();
  proof:=ocais_private.finance_actor(p_actor,case when op='read' then 'finance_read'
    when op in ('approve','reject','refund_unknown','refund_complete','case_assign') then 'finance_review' else 'finance_request' end,op<>'read');
  if proof is null then return null; end if;
  if op='read' then
    return ocais_private.finance_summary(current_date)||jsonb_build_object(
      'cases',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc) from
        (select * from ocais_private.payment_cases order by created_at desc limit 100) c),'[]'::jsonb),
      'unmatched',coalesce((select jsonb_agg(to_jsonb(u) order by u.received_at desc) from (select * from ocais_private.payment_unmatched order by received_at desc limit 100) u),'[]'::jsonb),
      'proposals',coalesce((select jsonb_agg(to_jsonb(p)-'requester_proof' order by p.created_at desc) from
        (select * from ocais_private.finance_proposals order by created_at desc limit 100) p),'[]'::jsonb));
  end if;
  if not ocais_private.payment_fixture(p_input->>'fixtureKey') then return null; end if;
  if op='reconcile' then
    snapshot:=ocais_private.finance_summary(coalesce((p_input->>'day')::date,current_date));
    insert into ocais_private.finance_reconciliation_runs(day,operator,cursor,snapshot)
      values(coalesce((p_input->>'day')::date,current_date),proof[4],(p_input->>'request')::uuid,snapshot)
      on conflict(cursor) do nothing;
    select r.snapshot into snapshot from ocais_private.finance_reconciliation_runs r where r.cursor=(p_input->>'request')::uuid and r.operator=proof[4];
    return snapshot;
  end if;
  if op in ('case_open','case_assign') then
    select * into case_action from ocais_private.payment_case_actions where request_id=(p_input->>'request')::uuid;
    if found then
      if case_action.operator<>proof[1] or case_action.action is distinct from substring(op from 6) then return null; end if;
      return jsonb_build_object('id',case_action.case_id,'state','recorded');
    end if;
    if op='case_open' then
      select * into capture from ocais_private.payment_captures where id=(p_input->>'captureId')::uuid;
      if not found or kind not in ('duplicate_payment','wrong_amount','undelivered_service','hospital_disruption','required_exception')
        or length(btrim(coalesce(p_input->>'evidence',''))) not between 1 and 250 then return null; end if;
      select i.* into i from ocais_private.payment_intents i join ocais_private.payment_attempts a on a.intent_id=i.id where a.id=capture.attempt_id;
      if i.environment<>'synthetic' then return null; end if;
      insert into ocais_private.payment_cases(intent_id,evidence_id,category,evidence_note,opened_by)
        values(i.id,capture.id,kind,p_input->>'evidence',proof[1]) on conflict(intent_id,evidence_id,category) do nothing;
      select * into support from ocais_private.payment_cases where intent_id=i.id and evidence_id=capture.id and category=kind;
      if support.opened_by is distinct from proof[1] or support.evidence_note is distinct from p_input->>'evidence' then return null; end if;
    else
      select * into support from ocais_private.payment_cases where id=(p_input->>'caseId')::uuid and status='open' for update;
      if not found or support.opened_by=proof[1] or support.assigned_to is not null and support.assigned_to<>proof[1] then return null; end if;
      update ocais_private.payment_cases set assigned_to=proof[1],assigned_at=coalesce(assigned_at,clock_timestamp()) where id=support.id;
    end if;
    insert into ocais_private.payment_case_actions(request_id,case_id,operator,action)
      values((p_input->>'request')::uuid,support.id,proof[1],substring(op from 6));
    return jsonb_build_object('id',support.id,'state','recorded');
  end if;
  if op='propose' then
    select * into capture from ocais_private.payment_captures where id=(p_input->>'captureId')::uuid;
    if not found then return null; end if;
    select i.* into i from ocais_private.payment_intents i join ocais_private.payment_attempts a on a.intent_id=i.id where a.id=capture.attempt_id;
    amount:=(p_input->>'amountPaise')::bigint;
    if i.environment<>'synthetic' or amount is null or amount<=0 or amount>capture.amount_paise
      or kind not in ('settlement','remittance','refund')
      or kind='remittance' and capture.provider<>'cash' or kind='settlement' and capture.provider='cash'
      or kind='refund' and not exists(select from ocais_private.payment_cases c where c.intent_id=i.id and c.evidence_id=capture.id and c.status='open')
      or length(btrim(coalesce(p_input->>'reference',''))) not between 1 and 128
      or length(btrim(coalesce(p_input->>'evidence',''))) not between 1 and 250 then return null; end if;
    insert into ocais_private.finance_proposals(request_id,capture_id,hospital_id,kind,reference,amount_paise,evidence,requester,requester_proof)
      values((p_input->>'request')::uuid,capture.id,i.hospital_id,kind,p_input->>'reference',amount,p_input->>'evidence',proof[1],proof)
      on conflict(request_id) do nothing;
    select * into proposal from ocais_private.finance_proposals where request_id=(p_input->>'request')::uuid and requester=proof[1];
    if proposal.capture_id is distinct from capture.id or proposal.amount_paise is distinct from amount or proposal.kind is distinct from kind
      or proposal.reference is distinct from p_input->>'reference' or proposal.evidence is distinct from p_input->>'evidence' then return null; end if;
    return jsonb_build_object('id',proposal.id,'state',proposal.status);
  end if;
  select * into proposal from ocais_private.finance_proposals where id=(p_input->>'proposalId')::uuid for update;
  if not found or proposal.requester=proof[1] then return null; end if;
  if op in ('approve','reject') then
    if proposal.status<>'pending' then return jsonb_build_object('id',proposal.id,'state',proposal.status); end if;
    if not ocais_private.branch_proof(proposal.requester_proof,'finance_request') then return null; end if;
    if op='reject' then
      update ocais_private.finance_proposals set status='rejected',reviewer=proof[1],decided_at=clock_timestamp() where id=proposal.id;
      return jsonb_build_object('id',proposal.id,'state','rejected');
    end if;
    select * into capture from ocais_private.payment_captures where id=proposal.capture_id;
    select coalesce(sum(p.amount_paise),0) into allocation from ocais_private.finance_proposals p
      where p.capture_id=capture.id and p.kind=proposal.kind and p.status in ('approved','refund_unknown','refunded');
    if allocation+proposal.amount_paise>capture.amount_paise then return null; end if;
    perform ocais_private.finance_post(proposal.hospital_id,proposal.id,proposal.kind,
      case when proposal.kind in ('settlement','remittance') then 'bank'
        when exists(select from ocais_private.payment_fulfilments f where f.capture_id=proposal.capture_id) then 'service_proceeds' else 'unapplied' end,
      case proposal.kind when 'settlement' then 'provider_clearing' when 'remittance' then 'cash_due' else 'refund_payable' end,
      proposal.amount_paise);
    update ocais_private.finance_proposals set status='approved',reviewer=proof[1],decided_at=clock_timestamp() where id=proposal.id;
    return jsonb_build_object('id',proposal.id,'state','approved');
  elsif op='refund_unknown' and proposal.kind='refund' and proposal.status='approved' then
    update ocais_private.finance_proposals set status='refund_unknown' where id=proposal.id;
    return jsonb_build_object('id',proposal.id,'state','refund_unknown');
  elsif op='refund_complete' and proposal.kind='refund' then
    if proposal.status='refunded' then
      if exists(select from ocais_private.finance_refund_results r where r.proposal_id=proposal.id and r.provider_ref=p_input->>'reference')
        then return jsonb_build_object('id',proposal.id,'state','refunded'); end if;
      return null;
    end if;
    if proposal.status not in ('approved','refund_unknown') or length(btrim(coalesce(p_input->>'reference',''))) not between 1 and 128
      or length(btrim(coalesce(p_input->>'evidence',''))) not between 1 and 250 then return null; end if;
    insert into ocais_private.finance_refund_results(proposal_id,provider_ref,evidence,verified_by)
      values(proposal.id,p_input->>'reference',p_input->>'evidence',proof[4]);
    perform ocais_private.finance_post(proposal.hospital_id,proposal.id,'refund_completion','refund_payable','bank',proposal.amount_paise);
    update ocais_private.finance_proposals set status='refunded' where id=proposal.id;
    return jsonb_build_object('id',proposal.id,'state','refunded');
  end if;
  return null;
exception when invalid_text_representation or numeric_value_out_of_range or unique_violation then return null;
end $$;
revoke all on function ocais_private.finance_actor(text,text,boolean),ocais_private.finance_summary(date),
  public.phase7i_finance(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7i_finance(text,jsonb) to service_role;

create function ocais_private.finance_posting_open() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select from ocais_private.finance_journals j where j.id=new.journal_id and j.writer_xid=pg_current_xact_id())
    then raise insufficient_privilege using message='Committed journal is immutable'; end if;
  return new;
end $$;
create trigger finance_posting_open before insert on ocais_private.finance_postings for each row execute function ocais_private.finance_posting_open();
revoke all on function ocais_private.finance_posting_open() from public,anon,authenticated,service_role;

create or replace function public.phase7f_desk(p_actor text,p_input jsonb)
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
    if exists(select from ocais_private.payment_intents i where (intent.reservation_id is not null and i.reservation_id=intent.reservation_id)
      or (intent.upgrade_visit_id is not null and i.upgrade_visit_id=intent.upgrade_visit_id)) then return null; end if;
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
