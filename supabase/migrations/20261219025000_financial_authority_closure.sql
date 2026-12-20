
-- Phase 7I.1 authority closure. Existing historical rows are retained.
create table ocais_private.legacy_finance_test_keys (
  digest bytea primary key references ocais_private.booking_synthetic_keys(digest) on delete cascade
);
create table ocais_private.legacy_finance_test_visits (
  appointment_id uuid primary key references public.appointments(id),
  recorded_at timestamptz not null default clock_timestamp()
);
alter table ocais_private.legacy_finance_test_keys enable row level security;
alter table ocais_private.legacy_finance_test_visits enable row level security;
revoke all on ocais_private.legacy_finance_test_keys,ocais_private.legacy_finance_test_visits from public,anon,authenticated,service_role;

create function ocais_private.legacy_finance_fixture(p_key text)
returns boolean language sql stable set search_path='' as $$
  select ocais_private.payment_fixture(p_key) and exists(
    select from ocais_private.legacy_finance_test_keys k where k.digest=extensions.digest(p_key,'sha256'))
$$;

alter function public.phase7e_synthetic_checkout(text,uuid,text) set schema ocais_private;
revoke all on function ocais_private.phase7e_synthetic_checkout(text,uuid,text) from public,anon,authenticated,service_role;
create function public.phase7e_synthetic_checkout(p_actor text,p_reservation uuid,p_fixture_key text)
returns boolean language sql security definer set search_path='' as $$
  select case when ocais_private.legacy_finance_fixture(p_fixture_key)
    then ocais_private.phase7e_synthetic_checkout(p_actor,p_reservation,p_fixture_key) else false end
$$;

alter function ocais_private.booking_run(text,jsonb,boolean) rename to booking_run_v44;
create function ocais_private.booking_run(p_actor text,p_input jsonb,p_desk boolean)
returns jsonb language plpgsql set search_path='' as $$
declare answer jsonb; visit uuid;
begin
  if ocais_private.legacy_finance_fixture(p_input->>'fixtureKey') then
    answer:=ocais_private.booking_run_v44(p_actor,p_input,p_desk);
    if p_input->>'action' in ('confirm','walkin_confirm') and answer->>'state'='confirmed' then
      select appointment_id into visit from ocais_private.booking_reservations
        where id=(p_input->>'id')::uuid and amount_paise>0;
      if visit is not null then
        insert into ocais_private.legacy_finance_test_visits values(visit) on conflict do nothing;
      end if;
    end if;
    return answer;
  end if;
  return ocais_private.booking_run_v44(p_actor,p_input-'fixtureKey',p_desk);
end $$;

alter function public.phase7f_desk(text,jsonb) set schema ocais_private;
revoke all on function ocais_private.phase7f_desk(text,jsonb) from public,anon,authenticated,service_role;
create function public.phase7f_desk(p_actor text,p_input jsonb)
returns jsonb language sql security definer set search_path='' as $$
  select case when p_input->>'action' in ('pay_online','test_capture','test_no_debit','cash_confirm','upgrade')
    and not ocais_private.legacy_finance_fixture(p_input->>'fixtureKey') then null
    else ocais_private.phase7f_desk(p_actor,p_input) end
$$;

create function ocais_private.check_paid_visit_finances()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.booking_reservation_id is not null and exists(
    select from ocais_private.booking_reservations b where b.id=new.booking_reservation_id and b.amount_paise>0)
    and not exists(select from ocais_private.legacy_finance_test_visits t where t.appointment_id=new.id)
    and not exists (
      select from ocais_private.payment_fulfilments f
      join ocais_private.payment_intents i on i.id=f.intent_id and i.reservation_id=new.booking_reservation_id
      join ocais_private.payment_entitlements e on e.intent_id=f.intent_id and e.appointment_id=f.appointment_id
      join ocais_private.finance_journals j on j.source_id=f.capture_id and j.hospital_id=new.hospital_id and j.purpose='service_fulfilment'
      where f.appointment_id=new.id and f.receipt_digest is not null
    ) then raise check_violation using message='Paid appointment requires financial fulfilment, receipt and entitlement'; end if;
  return null;
end $$;
create constraint trigger paid_visit_financial_integrity after insert or update of booking_reservation_id on public.appointments
  deferrable initially deferred for each row execute function ocais_private.check_paid_visit_finances();
revoke all on function ocais_private.legacy_finance_fixture(text),ocais_private.booking_run(text,jsonb,boolean),
  ocais_private.booking_run_v44(text,jsonb,boolean),ocais_private.check_paid_visit_finances(),
  public.phase7e_synthetic_checkout(text,uuid,text),public.phase7f_desk(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7e_synthetic_checkout(text,uuid,text),public.phase7f_desk(text,jsonb) to service_role;

create table ocais_private.unmatched_payment_matches (
  unmatched_id uuid primary key references ocais_private.payment_unmatched(id),
  attempt_id uuid not null references ocais_private.payment_attempts(id),
  inbox_id uuid not null unique references ocais_private.payment_inbox(id),
  observed_at timestamptz not null default clock_timestamp()
);
create table ocais_private.unmatched_payment_conflicts (
  unmatched_id uuid not null references ocais_private.unmatched_payment_matches(unmatched_id),
  inbox_id uuid not null unique references ocais_private.payment_inbox(id),
  primary key(unmatched_id,inbox_id)
);
create table ocais_private.unmatched_payment_reviews (
  unmatched_id uuid primary key references ocais_private.unmatched_payment_matches(unmatched_id),
  proposer_proof uuid[] not null,
  evidence text not null check(length(btrim(evidence)) between 1 and 250),
  proposed_at timestamptz not null default clock_timestamp()
);
create table ocais_private.unmatched_payment_resolutions (
  unmatched_id uuid primary key references ocais_private.unmatched_payment_reviews(unmatched_id),
  reviewer uuid not null,
  capture_id uuid not null unique references ocais_private.payment_captures(id),
  outcome text not null check(outcome in ('resolved_fulfilled','resolved_suspense')),
  resolved_at timestamptz not null default clock_timestamp()
);
create table ocais_private.finance_command_receipts (
  request_id uuid primary key,
  person_id uuid not null,
  fingerprint bytea not null,
  result jsonb not null,
  recorded_at timestamptz not null default clock_timestamp()
);
do $$
declare name text;
begin
  foreach name in array array['unmatched_payment_matches','unmatched_payment_conflicts','unmatched_payment_reviews','unmatched_payment_resolutions','finance_command_receipts'] loop
    execute format('alter table ocais_private.%I enable row level security',name);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',name);
    execute format('create trigger financial_history_immutable before update or delete on ocais_private.%I for each row execute function ocais_private.finance_immutable()',name);
  end loop;
end $$;

alter function public.phase7i_provider_event(text,text,text,text) set schema ocais_private;
revoke all on function ocais_private.phase7i_provider_event(text,text,text,text) from public,anon,authenticated,service_role;
create function public.phase7i_provider_event(p_body text,p_signature text,p_event_id text,p_fixture_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare body jsonb; answer jsonb; matched uuid; orphan uuid; verified_inbox uuid;
begin
  answer:=ocais_private.phase7i_provider_event(p_body,p_signature,p_event_id,p_fixture_key);
  if answer is null then return null; end if;
  -- The previous authority verified original bytes and acquired the financial and booking locks.
  body:=p_body::jsonb;
  if body->>'status' is distinct from 'captured' or body->>'currency' is distinct from 'INR' then return answer; end if;
  select u.id,a.id,e.id into orphan,matched,verified_inbox
  from ocais_private.payment_unmatched u
  join ocais_private.payment_attempts a on a.id::text=body->>'attemptId' and a.order_ref=body->>'orderRef'
    and a.provider='razorpay' and a.merchant=body->>'merchant' and a.environment=body->>'environment'
  join ocais_private.payment_inbox e on e.attempt_id=a.id and e.provider=a.provider and e.merchant=a.merchant
    and e.environment=a.environment and e.event_ref=p_event_id and e.digest=extensions.digest(p_body,'sha256')
    and e.disposition='verified'
  where u.payment_ref=body->>'paymentRef' and u.amount_paise=(body->>'amountPaise')::bigint
    and not exists(select from ocais_private.payment_inbox other where other.provider=e.provider and other.merchant=e.merchant
      and other.environment=e.environment and other.event_ref=e.event_ref and other.id<>e.id);
  if found then
    if exists(select from ocais_private.unmatched_payment_resolutions r where r.unmatched_id=orphan) then
      update ocais_private.payment_cases set status='closed' where evidence_id=verified_inbox and category='unmatched_capture_conflict'
        and exists(select from ocais_private.unmatched_payment_matches where unmatched_id=orphan and attempt_id=matched);
      return (select ocais_private.payment_snapshot(i) from ocais_private.payment_attempts a
        join ocais_private.payment_intents i on i.id=a.intent_id
        join ocais_private.unmatched_payment_matches m on m.attempt_id=a.id
        where m.unmatched_id=orphan and m.attempt_id=matched);
    end if;
    insert into ocais_private.unmatched_payment_matches(unmatched_id,attempt_id,inbox_id)
      values(orphan,matched,verified_inbox) on conflict(unmatched_id) do nothing;
    if exists(select from ocais_private.unmatched_payment_matches m where m.unmatched_id=orphan and m.attempt_id<>matched) then
      insert into ocais_private.unmatched_payment_conflicts values(orphan,verified_inbox) on conflict do nothing;
    end if;
    update ocais_private.payment_attempts set state='reconcile' where id=matched and state<>'captured';
    return '{"state":"reconcile"}';
  end if;
  return answer;
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;

create function ocais_private.review_unmatched_payment(p_proof uuid[],p_input jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare target uuid:=(p_input->>'unmatchedId')::uuid; match ocais_private.unmatched_payment_matches;
  review ocais_private.unmatched_payment_reviews; captured ocais_private.payment_captures;
  resolved ocais_private.unmatched_payment_resolutions; orphan ocais_private.payment_unmatched;
  attempt ocais_private.payment_attempts; intent ocais_private.payment_intents; outcome text;
begin
  select * into match from ocais_private.unmatched_payment_matches where unmatched_id=target for update;
  if not found or exists(select from ocais_private.unmatched_payment_conflicts where unmatched_id=target) then return null; end if;
  select * into attempt from ocais_private.payment_attempts where id=match.attempt_id;
  select * into intent from ocais_private.payment_intents where id=attempt.intent_id;
  if intent.environment<>'synthetic' or intent.fixture_digest is distinct from extensions.digest(p_input->>'fixtureKey','sha256') then
    return null;
  end if;
  select * into review from ocais_private.unmatched_payment_reviews where unmatched_id=target;
  if p_input->>'action'='unmatched_propose' then
    if review.unmatched_id is not null or length(btrim(coalesce(p_input->>'evidence',''))) not between 1 and 250 then return null; end if;
    insert into ocais_private.unmatched_payment_reviews(unmatched_id,proposer_proof,evidence) values(target,p_proof,p_input->>'evidence');
    return jsonb_build_object('id',target,'state','reviewed');
  end if;
  if review.unmatched_id is null or review.proposer_proof[1]=p_proof[1] or review.proposer_proof[4]=p_proof[4]
    or not ocais_private.branch_proof(review.proposer_proof,'finance_request') then return null; end if;
  select * into resolved from ocais_private.unmatched_payment_resolutions where unmatched_id=target;
  if found then return jsonb_build_object('id',target,'state',resolved.outcome); end if;

  select * into orphan from ocais_private.payment_unmatched where id=target;
  insert into ocais_private.payment_captures(attempt_id,provider,merchant,environment,payment_ref,amount_paise,currency,inbox_id)
    values(attempt.id,attempt.provider,attempt.merchant,attempt.environment,orphan.payment_ref,orphan.amount_paise,'INR',match.inbox_id)
    returning * into captured;
  perform ocais_private.finance_post(null,target,'unmatched_reclassified','unapplied','provider_clearing',orphan.amount_paise);
  perform ocais_private.finance_post(intent.hospital_id,captured.id,'verified_capture','provider_clearing','unapplied',orphan.amount_paise);
  if ocais_private.payment_fulfil(intent,captured) is not null then
    outcome:='resolved_fulfilled';
    update ocais_private.payment_attempts set state='captured' where id=attempt.id;
  else
    outcome:='resolved_suspense';
    insert into ocais_private.payment_cases(intent_id,evidence_id,category) values(intent.id,captured.id,'unapplied_capture');
  end if;
  update ocais_private.payment_cases set status='closed' where evidence_id=match.inbox_id and category='unmatched_capture_conflict';
  insert into ocais_private.unmatched_payment_resolutions(unmatched_id,reviewer,capture_id,outcome) values(target,p_proof[1],captured.id,outcome);
  return jsonb_build_object('id',target,'state',outcome);
end $$;

alter table ocais_private.finance_journals drop constraint finance_journals_check;
alter table ocais_private.finance_journals add check(hospital_id is not null or purpose in ('unmatched_capture','unmatched_reclassified'));

create function ocais_private.finance_evidence()
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'payments',coalesce((select jsonb_agg(to_jsonb(p) order by p.received_at desc) from (
      select c.id,c.payment_ref,c.provider,c.amount_paise,c.received_at,i.hospital_id,
        f.receipt_id,f.appointment_id,exists(select from ocais_private.payment_cases pc where pc.evidence_id=c.id and pc.status='open') as refund_review,
        array_remove(array[
          case when c.provider<>'cash' and e.id is null then 'missing_provider_evidence' end,
          case when c.amount_paise<>i.amount_paise then 'amount_mismatch' end,
          case when ledger.amount is distinct from c.amount_paise then 'capture_ledger_mismatch' end,
          case when f.intent_id is null then 'fulfilment_pending' end,
          case when f.intent_id is not null and f.receipt->>'amountPaise' is distinct from c.amount_paise::text then 'receipt_mismatch' end,
          case when f.intent_id is not null and ent.intent_id is null then 'entitlement_missing' end,
          case when c.provider='cash' and f.intent_id is not null and settled.amount<c.amount_paise then 'remittance_outstanding' end
        ],null) as discrepancies,settled.amount as settled_paise
      from ocais_private.payment_captures c
      join ocais_private.payment_attempts a on a.id=c.attempt_id
      join ocais_private.payment_intents i on i.id=a.intent_id
      left join ocais_private.payment_inbox e on e.id=c.inbox_id and e.attempt_id=c.attempt_id
      left join ocais_private.payment_fulfilments f on f.capture_id=c.id
      left join ocais_private.payment_entitlements ent on ent.appointment_id=f.appointment_id and ent.intent_id=f.intent_id
      cross join lateral (select sum(p.debit) as amount from ocais_private.finance_journals j
        join ocais_private.finance_postings p on p.journal_id=j.id
        where j.source_id=c.id and j.purpose=case when c.provider<>'cash' then 'verified_capture'
          when f.intent_id is null then 'unapplied_cash' else 'service_fulfilment' end) ledger
      cross join lateral (select coalesce(sum(p.amount_paise),0) as amount from ocais_private.finance_proposals p
        where p.capture_id=c.id and p.status='approved' and p.kind in ('settlement','remittance')) settled
      order by c.received_at desc limit 100
    ) p),'[]'::jsonb),
    'unmatched',coalesce((select jsonb_agg(to_jsonb(u) order by u.received_at desc) from (
      select raw.id,raw.payment_ref,raw.order_ref,raw.amount_paise,raw.received_at,
        floor(extract(epoch from (statement_timestamp()-raw.received_at))/60)::bigint as age_minutes,
        m.attempt_id,review.proposed_at,resolution.resolved_at,
        exists(select from ocais_private.unmatched_payment_conflicts conflict where conflict.unmatched_id=raw.id) as conflicting,
        coalesce(resolution.outcome,case when review.unmatched_id is null then 'unresolved' else 'reviewed' end) as state
      from ocais_private.payment_unmatched raw
      left join ocais_private.unmatched_payment_matches m on m.unmatched_id=raw.id
      left join ocais_private.unmatched_payment_reviews review on review.unmatched_id=raw.id
      left join ocais_private.unmatched_payment_resolutions resolution on resolution.unmatched_id=raw.id
      order by raw.received_at desc limit 100
    ) u),'[]'::jsonb))
$$;

alter function public.phase7i_finance(text,jsonb) set schema ocais_private;
revoke all on function ocais_private.phase7i_finance(text,jsonb) from public,anon,authenticated,service_role;
create function public.phase7i_finance(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_input->>'action'; proof uuid[]; nonce uuid; fingerprint bytea;
  prior ocais_private.finance_command_receipts; answer jsonb; day date;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or op is null then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform ocais_private.booking_lock();
  proof:=ocais_private.finance_actor(p_actor,case when op='read' then 'finance_read'
    when op in ('approve','reject','refund_unknown','refund_complete','case_assign','unmatched_approve') then 'finance_review'
    else 'finance_request' end,op<>'read');
  if proof is null then return null; end if;
  if op='read' then
    return ocais_private.phase7i_finance(p_actor,p_input)||ocais_private.finance_evidence()||
      jsonb_build_object('operator',proof[1],
        'mayRequest',ocais_private.finance_actor(p_actor,'finance_request',false) is not null,
        'mayReview',ocais_private.finance_actor(p_actor,'finance_review',false) is not null);
  end if;
  if not ocais_private.payment_fixture(p_input->>'fixtureKey') then return null; end if;
  nonce:=(p_input->>'request')::uuid;
  if nonce is null then return null; end if;
  fingerprint:=extensions.digest((p_input-'request'-'fixtureKey')::text,'sha256');
  select * into prior from ocais_private.finance_command_receipts where request_id=nonce;
  if found then
    if prior.person_id=proof[1] and prior.fingerprint=fingerprint then return prior.result; end if;
    return null;
  end if;
  if op in ('unmatched_propose','unmatched_approve') then answer:=ocais_private.review_unmatched_payment(proof,p_input);
  elsif op='reconcile' then
    day:=coalesce((p_input->>'day')::date,current_date);
    answer:=ocais_private.finance_summary(day)||ocais_private.finance_evidence();
    insert into ocais_private.finance_reconciliation_runs(day,operator,cursor,snapshot)
      values(day,proof[4],nonce,answer) on conflict(cursor) do nothing;
    if not found then return null; end if;
  else answer:=ocais_private.phase7i_finance(p_actor,p_input); end if;
  if answer is not null then
    insert into ocais_private.finance_command_receipts values(nonce,proof[1],fingerprint,answer);
  end if;
  return answer;
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;
revoke all on function public.phase7i_finance(text,jsonb),public.phase7i_provider_event(text,text,text,text),
  ocais_private.review_unmatched_payment(uuid[],jsonb),ocais_private.finance_evidence() from public,anon,authenticated,service_role;
grant execute on function public.phase7i_finance(text,jsonb),public.phase7i_provider_event(text,text,text,text) to service_role;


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
        or ocais_private.legacy_finance_fixture(p_fixture_key) and exists(select from ocais_private.queue_test_entitlements t join ocais_private.booking_synthetic_keys k
          on k.digest=t.fixture_digest and k.expires_at>now_at where t.appointment_id=a.id and t.patient_id=patient
          and t.expires_at>now_at and t.fixture_digest=extensions.digest(p_fixture_key,'sha256')))
  ),'[]'::jsonb));
end $$;
