
-- Phase 7J notification authority. No provider transport is activated by this migration.
create table ocais_private.notification_preferences (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  language text not null default 'en' check(language in ('en','hi','mr')),
  routine boolean not null default true,
  push boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
create table ocais_private.notification_events (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  hospital_id uuid references public.hospitals(id),
  reservation_id uuid references ocais_private.booking_reservations(id),
  appointment_id uuid references public.appointments(id),
  category text not null check(category in ('booking_confirmed','payment_verified','cancelled','payment_review','refund_status','disruption','absence','five_ahead','three_ahead','next','called','missed','recall','delay','prepare','depart','followup_before','followup_today','security_factor')),
  occurrence text not null,
  essential boolean not null default false,
  template_version integer not null default 1 check(template_version=1),
  due_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  read_at timestamptz,
  suppressed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique(patient_id,category,occurrence),
  check(expires_at>due_at),
  check(hospital_id is not null or category='security_factor' and essential)
);
create index notification_due on ocais_private.notification_events(patient_id,due_at) where suppressed_at is null;
create table ocais_private.notification_subscriptions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  native_session uuid not null,
  device_id uuid not null,
  endpoint text not null unique check(length(endpoint) between 10 and 2048),
  public_key text not null check(length(public_key) between 20 and 200),
  auth_key text not null check(length(auth_key) between 12 and 100),
  retired_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique(patient_id,device_id)
);
create table ocais_private.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references ocais_private.notification_events(id) on delete cascade,
  channel text not null check(channel in ('in_app','push','whatsapp','sms')),
  state text not null default 'pending' check(state in ('pending','claimed','accepted','delivered','failed','unknown','suppressed','expired')),
  language text not null check(language in ('en','hi','mr')),
  attempts integer not null default 0 check(attempts between 0 and 4),
  due_at timestamptz not null,
  claim_id uuid unique,
  claimed_at timestamptz,
  unique(event_id,channel)
);
create table ocais_private.notification_attempts (
  id uuid primary key,
  job_id uuid not null references ocais_private.notification_jobs(id),
  sequence integer not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(job_id,sequence)
);
create table ocais_private.notification_delivery_evidence (
  event_ref uuid primary key,
  attempt_id uuid not null references ocais_private.notification_attempts(id),
  outcome text not null check(outcome in ('accepted','delivered','transient','permanent','unknown')),
  cost_paise integer not null check(cost_paise>=0),
  segments integer not null check(segments>=0),
  environment text not null default 'synthetic' check(environment='synthetic'),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(attempt_id,outcome)
);
create table ocais_private.notification_escalations (
  event_id uuid primary key references ocais_private.notification_events(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
create table ocais_private.notification_travel (
  appointment_id uuid primary key references public.appointments(id),
  patient_id uuid not null references public.patients(id) on delete cascade,
  journey_minutes integer not null check(journey_minutes between 0 and 600),
  buffer_minutes integer not null check(buffer_minutes between 0 and 120),
  estimate_at timestamptz,
  changed_at timestamptz not null default clock_timestamp()
);
create table ocais_private.notification_estimates (
  appointment_id uuid primary key references public.appointments(id),
  baseline timestamptz not null
);
do $$
declare n text;
begin
  foreach n in array array['notification_preferences','notification_events','notification_subscriptions','notification_jobs','notification_attempts','notification_delivery_evidence','notification_escalations','notification_travel','notification_estimates'] loop
    execute format('alter table ocais_private.%I enable row level security',n);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',n);
  end loop;
end $$;
create trigger notification_attempt_immutable before update or delete on ocais_private.notification_attempts for each row execute function ocais_private.finance_immutable();
create trigger notification_evidence_immutable before update or delete on ocais_private.notification_delivery_evidence for each row execute function ocais_private.finance_immutable();

create function ocais_private.notification_emit(p_patient uuid,p_hospital uuid,p_reservation uuid,p_visit uuid,p_category text,p_occurrence text,p_essential boolean,p_due timestamptz,p_expiry timestamptz)
returns void language plpgsql set search_path='' as $$
declare e uuid; lang text;
begin
  if p_patient is null or p_expiry<=p_due then return; end if;
  select language into lang from ocais_private.notification_preferences where patient_id=p_patient;
  insert into ocais_private.notification_events(patient_id,hospital_id,reservation_id,appointment_id,category,occurrence,essential,due_at,expires_at)
    values(p_patient,p_hospital,p_reservation,p_visit,p_category,p_occurrence,p_essential,p_due,p_expiry)
    on conflict(patient_id,category,occurrence) do nothing returning id into e;
  if e is null then return; end if;
  insert into ocais_private.notification_jobs(event_id,channel,state,language,due_at)
    values(e,'in_app','delivered',coalesce(lang,'en'),p_due);
  if p_essential or exists(select from ocais_private.notification_preferences p where p.patient_id=p_patient and p.routine and p.push) then
    insert into ocais_private.notification_jobs(event_id,channel,language,due_at)
      values(e,'push',coalesce(lang,'en'),p_due);
  end if;
end $$;

create function ocais_private.notification_booking_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
declare b ocais_private.booking_reservations; category text; recipient uuid; essential boolean;
begin
  select * into b from ocais_private.booking_reservations where id=new.reservation_id;
  category:=case new.action when 'Waiting' then 'booking_confirmed' when 'PaymentFulfilled' then 'payment_verified'
    when 'VoluntaryCancelled' then 'cancelled' when 'HospitalDisruption' then 'disruption'
    when 'ReconciliationRequired' then 'payment_review' end;
  if category is null then return new; end if;
  recipient:=b.beneficiary;
  essential:=category='disruption';
  perform ocais_private.notification_emit(recipient,b.hospital_id,b.id,b.appointment_id,category,b.id::text,essential,new.occurred_at,new.occurred_at+interval '7 days');
  if b.family_id is not null and b.initiator<>recipient and ocais_private.phase7d_booking_allowed(b.initiator,b.family_id) then
    perform ocais_private.notification_emit(b.initiator,b.hospital_id,b.id,b.appointment_id,category,b.id::text,essential,new.occurred_at,new.occurred_at+interval '7 days');
  end if;
  return new;
end $$;
create trigger notification_booking_event after insert on ocais_private.booking_events for each row execute function ocais_private.notification_booking_outbox();

create function ocais_private.notification_financial_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
declare i ocais_private.payment_intents; visit uuid; category text; occurrence text; instant timestamptz:=clock_timestamp();
begin
  if tg_table_name='payment_fulfilments' then
    select * into i from ocais_private.payment_intents where id=new.intent_id;
    category:='payment_verified'; visit:=new.appointment_id; occurrence:=coalesce(i.reservation_id,i.id)::text;
  elsif tg_table_name='payment_cases' then
    select * into i from ocais_private.payment_intents where id=new.intent_id;
    category:='payment_review'; visit:=i.upgrade_visit_id; occurrence:=i.id::text;
  else
    if new.kind<>'refund' or new.status not in ('approved','refund_unknown','refunded') then return new; end if;
    select p.* into i from ocais_private.payment_intents p join ocais_private.payment_attempts a on a.intent_id=p.id
      join ocais_private.payment_captures c on c.attempt_id=a.id where c.id=new.capture_id;
    category:='refund_status';visit:=i.upgrade_visit_id;occurrence:=new.id::text||':'||new.status;
  end if;
  perform ocais_private.notification_emit(i.beneficiary,i.hospital_id,i.reservation_id,visit,category,occurrence,false,instant,instant+interval '7 days');
  return new;
end $$;
create trigger notification_payment_fulfilled after insert on ocais_private.payment_fulfilments for each row execute function ocais_private.notification_financial_outbox();
create trigger notification_payment_review after insert on ocais_private.payment_cases for each row execute function ocais_private.notification_financial_outbox();
create trigger notification_refund after update of status on ocais_private.finance_proposals for each row execute function ocais_private.notification_financial_outbox();

create function ocais_private.notification_disruption_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform ocais_private.notification_emit(a.patient_id,a.hospital_id,a.booking_reservation_id,a.id,'disruption',new.id::text||':'||a.id,true,new.started_at,new.started_at+interval '1 day')
  from public.appointments a where a.hospital_id=new.hospital_id and a.deleted_at is null and a.state in ('BOOKED','CHECKED_IN');
  return new;
end $$;
create trigger notification_disruption after insert on ocais_private.queue_disruptions for each row execute function ocais_private.notification_disruption_outbox();

create function ocais_private.notification_allowed(e ocais_private.notification_events)
returns boolean language sql stable set search_path='' as $$
  select exists(select from public.patients p where p.id=e.patient_id and p.deleted_at is null)
    and (e.appointment_id is null or exists(select from public.appointments a where a.id=e.appointment_id and a.deleted_at is null and (ocais_private.desk_visit_allowed(a,e.patient_id) or exists(select from ocais_private.booking_reservations r
      where r.appointment_id=a.id and r.initiator=e.patient_id and r.family_id is not null
        and ocais_private.phase7d_booking_allowed(e.patient_id,r.family_id)))))
    and (e.reservation_id is null or exists(select from ocais_private.booking_reservations r where r.id=e.reservation_id and (r.beneficiary=e.patient_id or r.initiator=e.patient_id and r.family_id is not null
        and ocais_private.phase7d_booking_allowed(e.patient_id,r.family_id))))
    and (e.essential or not exists(select from ocais_private.notification_preferences pref where pref.patient_id=e.patient_id and not pref.routine))
    and (e.category not in ('prepare','depart') or not exists(select from ocais_private.desk_arrivals where appointment_id=e.appointment_id))
    and (e.category<>'called' or exists(select from ocais_private.queue_marks m where m.appointment_id=e.appointment_id and m.called_at is not null and not m.held
      and e.occurrence=m.appointment_id::text||':'||m.called_at::text))
    and (e.category<>'missed' or exists(select from ocais_private.queue_marks m where m.appointment_id=e.appointment_id and m.missed and not m.held))
    and (e.category not in ('followup_before','followup_today') or exists(select from ocais_private.consultation_followups f
      join public.appointments a on a.id=f.appointment_id where f.appointment_id=e.appointment_id and a.state='COMPLETED'
        and e.occurrence=f.appointment_id::text||':'||f.recommended_on
        and (e.category='followup_before' or exists(select from ocais_private.phase7d_doctors() d
          where d.hospital_id=a.hospital_id and d.id=a.doctor_id and
            ocais_private.phase7d_availability(d.assignment_id,f.recommended_on)->>'state'='available'))))
    and (e.category not in ('five_ahead','three_ahead','next','called','missed','recall','delay','prepare','depart') or exists(
      select from public.appointments a join ocais_private.payment_entitlements p on p.appointment_id=a.id
      where a.id=e.appointment_id and a.state in ('BOOKED','CHECKED_IN') and a.deleted_at is null and not exists(select from ocais_private.queue_marks m where m.appointment_id=a.id and m.held)))
$$;

create function ocais_private.notification_refresh(p_patient uuid)
returns void language plpgsql set search_path='' as $$
declare b record; estimate jsonb; item jsonb; position integer; mark ocais_private.queue_marks; milestone text; instant timestamptz:=clock_timestamp(); earliest timestamptz; departure timestamptz; travel ocais_private.notification_travel;
begin
  for b in select a.id,a.hospital_id,a.doctor_id,a.booking_reservation_id,a.slot_date,r.assignment_id,h.timezone
    from public.appointments a join ocais_private.booking_reservations r on r.id=a.booking_reservation_id
    join public.hospitals h on h.id=a.hospital_id join ocais_private.payment_entitlements p on p.appointment_id=a.id
    where a.patient_id=p_patient and a.deleted_at is null and a.state in ('BOOKED','CHECKED_IN') loop
    estimate:=ocais_private.queue_estimate(b.hospital_id,b.doctor_id,b.assignment_id,b.slot_date,instant);
    select x into item from jsonb_array_elements(estimate->'rows') x where x->>'id'=b.id::text;
    position:=(item->>'position')::integer;
    earliest:=(item->>'earliest')::timestamptz;
    select * into mark from ocais_private.queue_marks where appointment_id=b.id;
    milestone:=case when mark.called_at is not null then 'called' when mark.missed then 'missed'
      when position=1 then 'next' when position=4 then 'three_ahead' when position=6 then 'five_ahead' end;
    if milestone is not null and not coalesce(mark.held,false) then
      perform ocais_private.notification_emit(p_patient,b.hospital_id,b.booking_reservation_id,b.id,milestone,
        b.id::text||':'||case when milestone='called' then mark.called_at::text else coalesce(mark.return_order,0)::text end,false,instant,instant+interval '5 minutes');
    end if;
    update ocais_private.notification_events e set suppressed_at=instant
      where e.appointment_id=b.id and e.category in ('called','missed','next','three_ahead','five_ahead') and e.category is distinct from milestone
        and e.suppressed_at is null and e.read_at is null;
    if earliest is not null then
      insert into ocais_private.notification_estimates values(b.id,earliest) on conflict do nothing;
      if earliest >= (select baseline from ocais_private.notification_estimates where appointment_id=b.id)+interval '15 minutes' then
        perform ocais_private.notification_emit(p_patient,b.hospital_id,b.booking_reservation_id,b.id,'delay',b.id::text,false,instant,instant+interval '15 minutes');
      end if;
    end if;
    select * into travel from ocais_private.notification_travel where appointment_id=b.id and patient_id=p_patient;
    if found then
      if earliest is null or exists(select from ocais_private.desk_arrivals where appointment_id=b.id) then
        update ocais_private.notification_events set suppressed_at=instant where appointment_id=b.id and notification_events.category in ('prepare','depart') and suppressed_at is null;
      else
        departure:=earliest-make_interval(mins=>travel.journey_minutes+travel.buffer_minutes);
        foreach milestone in array array['prepare','depart'] loop
          perform ocais_private.notification_emit(p_patient,b.hospital_id,b.booking_reservation_id,b.id,milestone,b.id::text,false,
            case when milestone='prepare' then departure-interval '10 minutes' else departure end,departure+interval '10 minutes');
          update ocais_private.notification_events e set due_at=case when milestone='prepare' then departure-interval '10 minutes' else departure end,
            expires_at=departure+interval '10 minutes',suppressed_at=null
            where e.appointment_id=b.id and e.category=milestone and e.read_at is null and e.due_at>instant;
          update ocais_private.notification_jobs j set due_at=e.due_at from ocais_private.notification_events e
            where j.event_id=e.id and e.appointment_id=b.id and e.category=milestone and j.state='pending';
        end loop;
      end if;
    end if;
  end loop;
  for b in select a.id,a.hospital_id,a.booking_reservation_id,f.recommended_on,f.recommended_at,h.timezone
    from ocais_private.consultation_followups f join public.appointments a on a.id=f.appointment_id join public.hospitals h on h.id=a.hospital_id
    where a.patient_id=p_patient and a.deleted_at is null and f.recommended_on >= (instant at time zone h.timezone)::date loop
    perform ocais_private.notification_emit(p_patient,b.hospital_id,b.booking_reservation_id,b.id,'followup_before',b.id::text||':'||b.recommended_on,false,
      (b.recommended_on-1)::timestamp at time zone b.timezone,b.recommended_on::timestamp at time zone b.timezone);
    perform ocais_private.notification_emit(p_patient,b.hospital_id,b.booking_reservation_id,b.id,'followup_today',b.id::text||':'||b.recommended_on,false,
      b.recommended_on::timestamp at time zone b.timezone,(b.recommended_on+1)::timestamp at time zone b.timezone);
  end loop;
end $$;

create function public.phase7j_notifications(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare patient uuid; op text:=p_input->>'action'; native uuid; target uuid; lang text; device uuid;
begin
  patient:=ocais_private.phase7d_patient_owner(p_actor,op<>'read');
  if patient is null then return null; end if;
  perform ocais_private.booking_lock();
  if op='preferences' then
    lang:=p_input->>'language';
    if lang not in ('en','hi','mr') or jsonb_typeof(p_input->'routine')<>'boolean' or jsonb_typeof(p_input->'push')<>'boolean' then return null; end if;
    insert into ocais_private.notification_preferences(patient_id,language,routine,push)
      values(patient,lang,(p_input->>'routine')::boolean,(p_input->>'push')::boolean)
      on conflict(patient_id) do update set language=excluded.language,routine=excluded.routine,push=excluded.push,updated_at=clock_timestamp();
    if not (p_input->>'push')::boolean then
      update ocais_private.notification_subscriptions set retired_at=clock_timestamp() where patient_id=patient and retired_at is null;
    end if;
  elsif op='mark_all' or op='mark' then
    update ocais_private.notification_events e set read_at=coalesce(e.read_at,clock_timestamp())
      where e.patient_id=patient and (op='mark_all' or e.id=(p_input->>'id')::uuid)
        and e.due_at<=clock_timestamp() and e.suppressed_at is null and ocais_private.notification_allowed(e);
  elsif op='subscribe' then
    select auth_session_id into native from public.app_sessions where token_hash=p_actor;
    device:=(p_input->>'deviceId')::uuid;
    if device is null or p_input->>'endpoint' !~ '^https://[^/]+/' or length(p_input->>'endpoint')>2048 then return null; end if;
    if exists(select from ocais_private.notification_subscriptions where endpoint=p_input->>'endpoint' and patient_id<>patient) then return null; end if;
    insert into ocais_private.notification_subscriptions(patient_id,native_session,device_id,endpoint,public_key,auth_key)
      values(patient,native,device,p_input->>'endpoint',p_input->>'publicKey',p_input->>'authKey')
      on conflict(patient_id,device_id) do update set native_session=excluded.native_session,endpoint=excluded.endpoint,public_key=excluded.public_key,auth_key=excluded.auth_key,retired_at=null;
  elsif op='unsubscribe' then
    update ocais_private.notification_subscriptions set retired_at=clock_timestamp() where patient_id=patient and device_id=(p_input->>'deviceId')::uuid;
  elsif op='travel' then
    target:=(p_input->>'visitId')::uuid;
    if not exists(select from public.appointments a join ocais_private.payment_entitlements e on e.appointment_id=a.id
      where a.id=target and a.patient_id=patient and a.state in ('BOOKED','CHECKED_IN') and a.deleted_at is null) then return null; end if;
    insert into ocais_private.notification_travel(appointment_id,patient_id,journey_minutes,buffer_minutes)
      values(target,patient,(p_input->>'journeyMinutes')::integer,coalesce((p_input->>'bufferMinutes')::integer,20))
      on conflict(appointment_id) do update set journey_minutes=excluded.journey_minutes,buffer_minutes=excluded.buffer_minutes,changed_at=clock_timestamp();
  elsif op<>'read' then return null; end if;
  perform ocais_private.notification_refresh(patient);
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'category',e.category,'read',e.read_at is not null,'createdAt',e.created_at,'visitId',e.appointment_id) order by e.created_at desc)
    from (select * from ocais_private.notification_events where patient_id=patient and suppressed_at is null and due_at<=clock_timestamp() and expires_at>clock_timestamp() order by created_at desc limit 100) e
    where ocais_private.notification_allowed(e)),'[]'::jsonb),
    'unread',(select count(*) from ocais_private.notification_events e where e.patient_id=patient and e.read_at is null and e.suppressed_at is null and e.due_at<=clock_timestamp() and e.expires_at>clock_timestamp() and ocais_private.notification_allowed(e)),
    'preferences',coalesce((select jsonb_build_object('language',p.language,'routine',p.routine,'push',p.push) from ocais_private.notification_preferences p where p.patient_id=patient),'{"language":"en","routine":true,"push":false}'::jsonb));
exception when invalid_text_representation or numeric_value_out_of_range or check_violation or unique_violation or not_null_violation then return null;
end $$;

create function public.phase7j_delivery(p_fixture_key text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_input->>'action'; job ocais_private.notification_jobs; notice ocais_private.notification_events;
  attempt uuid; callback_ref uuid; delivery_outcome text; body text; payload jsonb; cost integer; segment_count integer;
begin
  if not ocais_private.payment_fixture(p_fixture_key) then return null; end if;
  if op='claim' then
    perform ocais_private.booking_lock();
    perform ocais_private.notification_refresh(p.id) from (select distinct patient_id as id from public.appointments
      where patient_id is not null and state in ('BOOKED','CHECKED_IN') and deleted_at is null limit 100) p;
    for notice in select * from ocais_private.notification_events where due_at<=clock_timestamp() and suppressed_at is null and expires_at>clock_timestamp() loop
      if not ocais_private.notification_allowed(notice) then update ocais_private.notification_events set suppressed_at=clock_timestamp() where id=notice.id; end if;
    end loop;
    update ocais_private.notification_jobs j set state=case when e.expires_at<=clock_timestamp() then 'expired' else 'suppressed' end
      from ocais_private.notification_events e where e.id=j.event_id and j.state='pending' and (e.suppressed_at is not null or e.expires_at<=clock_timestamp());
    update ocais_private.notification_jobs set state='unknown' where state='claimed' and claimed_at<clock_timestamp()-interval '2 minutes';
    select j.* into job from ocais_private.notification_jobs j join ocais_private.notification_events e on e.id=j.event_id
      where (p_input->>'eventId' is null or j.event_id=(p_input->>'eventId')::uuid) and j.state='pending' and j.due_at<=clock_timestamp() and e.due_at<=clock_timestamp() and j.attempts<4 and e.expires_at>clock_timestamp()
      and e.suppressed_at is null and ocais_private.notification_allowed(e)
      and (j.channel<>'push' or e.essential or exists(select from ocais_private.notification_preferences pref
        join ocais_private.notification_subscriptions sub on sub.patient_id=pref.patient_id and sub.retired_at is null
        join public.app_sessions ses on ses.auth_session_id=sub.native_session and ses.expires_at>clock_timestamp()
        where pref.patient_id=e.patient_id and pref.push and pref.routine))
      order by j.due_at,j.id limit 1 for update of j skip locked;
    if not found then return null; end if;
    attempt:=gen_random_uuid();
    update ocais_private.notification_jobs set state='claimed',claim_id=attempt,claimed_at=clock_timestamp(),attempts=attempts+1 where id=job.id returning * into job;
    insert into ocais_private.notification_attempts values(attempt,job.id,job.attempts,clock_timestamp());
    return jsonb_build_object('jobId',job.id,'eventId',job.event_id,'attemptId',attempt,'channel',job.channel,'language',job.language);
  elsif op='callback' then
    body:=p_input->>'body';
    if body is null or length(body)>8192 or p_input->>'signature' is distinct from encode(extensions.hmac(body,p_fixture_key,'sha256'),'hex') then return null; end if;
    payload:=body::jsonb;
    attempt:=(payload->>'attemptId')::uuid;callback_ref:=(payload->>'eventRef')::uuid;
    delivery_outcome:=payload->>'outcome';cost:=coalesce((payload->>'costPaise')::integer,0);segment_count:=coalesce((payload->>'segments')::integer,0);
    select j.* into job from ocais_private.notification_jobs j join ocais_private.notification_attempts a on a.job_id=j.id where a.id=attempt for update of j;
    if not found or job.claim_id is distinct from attempt then return null; end if;
    if exists(select from ocais_private.notification_delivery_evidence d where d.event_ref=callback_ref) then
      if exists(select from ocais_private.notification_delivery_evidence d where d.event_ref=callback_ref and d.attempt_id=attempt and d.outcome=delivery_outcome and d.cost_paise=cost and d.segments=segment_count)
      then return jsonb_build_object('state',job.state); end if;
      return null;
    end if;
    if exists(select from ocais_private.notification_delivery_evidence d where d.attempt_id=attempt and d.outcome=delivery_outcome) then
      if exists(select from ocais_private.notification_delivery_evidence d where d.attempt_id=attempt and d.outcome=delivery_outcome and d.cost_paise=cost and d.segments=segment_count)
      then return jsonb_build_object('state',job.state); end if;
      return null;
    end if;
    if delivery_outcome in ('accepted','unknown') and cost<>0 then return null; end if;
    if job.state not in ('claimed','accepted','unknown') or delivery_outcome not in ('accepted','delivered','transient','permanent','unknown') then return null; end if;
    insert into ocais_private.notification_delivery_evidence(event_ref,attempt_id,outcome,cost_paise,segments) values(callback_ref,attempt,delivery_outcome,cost,segment_count);
    select * into notice from ocais_private.notification_events where id=job.event_id;
    update ocais_private.notification_jobs set state=case
      when delivery_outcome in ('accepted','delivered','unknown') then delivery_outcome
      when delivery_outcome='transient' and job.attempts<4 and notice.expires_at>clock_timestamp() and notice.suppressed_at is null and ocais_private.notification_allowed(notice) then 'pending'
      else 'failed' end,
      due_at=case when delivery_outcome='transient' then clock_timestamp()+make_interval(secs=>30*job.attempts) else due_at end
      where id=job.id returning * into job;
    if job.state='failed' and notice.essential and notice.expires_at>clock_timestamp() and notice.suppressed_at is null then
      if job.channel in ('push','whatsapp') then
        insert into ocais_private.notification_jobs(event_id,channel,language,due_at)
          values(notice.id,case job.channel when 'push' then 'whatsapp' else 'sms' end,job.language,clock_timestamp()) on conflict do nothing;
      else insert into ocais_private.notification_escalations values(notice.id,clock_timestamp()) on conflict do nothing; end if;
    end if;
    return jsonb_build_object('state',job.state);
  end if;
  return null;
exception when invalid_text_representation or numeric_value_out_of_range or check_violation or not_null_violation then return null;
end $$;
revoke all on function public.phase7j_notifications(text,jsonb),public.phase7j_delivery(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7j_notifications(text,jsonb),public.phase7j_delivery(text,jsonb) to service_role;


create function public.phase7j_overview(p_actor text,p_portal text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare context jsonb; hospital uuid;
begin
  if p_portal='hospital' then
    context:=ocais_private.consultation_staff_context(p_actor);
    if context->>'kind' is distinct from 'staff' or context->>'role' not in ('admin','receptionist','doctor') then return null; end if;
    hospital:=(context->>'hospitalId')::uuid;
  elsif p_portal='admin' then
    if ocais_private.finance_actor(p_actor,'notification_read',false) is null then return null; end if;
  else return null; end if;
  return jsonb_build_object('counts',coalesce((select jsonb_agg(to_jsonb(q)) from
    (select j.channel,j.state,count(*) as count from ocais_private.notification_jobs j
      join ocais_private.notification_events e on e.id=j.event_id where (hospital is null or e.hospital_id=hospital)
      and (context->>'role' is distinct from 'doctor' or exists(select from public.appointments a where a.id=e.appointment_id and a.doctor_id=(context->>'doctorId')::uuid))
      group by j.channel,j.state) q),'[]'::jsonb),
    'essentialFailures',(select count(*) from ocais_private.notification_escalations x join ocais_private.notification_events e on e.id=x.event_id where (hospital is null or e.hospital_id=hospital) and (context->>'role' is distinct from 'doctor' or exists(select from public.appointments a where a.id=e.appointment_id and a.doctor_id=(context->>'doctorId')::uuid))),
    'syntheticCostPaise',case when p_portal='admin' then (select coalesce(sum(cost),0) from (select max(d.cost_paise) cost from ocais_private.notification_delivery_evidence d group by d.attempt_id) charges) else null end);
end $$;
revoke all on function public.phase7j_overview(text,text) from public,anon,authenticated,service_role;
grant execute on function public.phase7j_overview(text,text) to service_role;

revoke all on function ocais_private.notification_emit(uuid,uuid,uuid,uuid,text,text,boolean,timestamptz,timestamptz),
 ocais_private.notification_booking_outbox(),ocais_private.notification_financial_outbox(),ocais_private.notification_disruption_outbox(),
 ocais_private.notification_allowed(ocais_private.notification_events),ocais_private.notification_refresh(uuid) from public,anon,authenticated,service_role;

alter table ocais_private.privileged_delegations drop constraint privileged_delegations_capability_check;
alter table ocais_private.privileged_delegations add constraint privileged_delegations_capability_check check (
  capability in ('request','review','execute','contain','appoint_request','appoint_review',
    'patient_recovery_request','patient_recovery_review','patient_history_request','patient_history_review',
    'branch_request','branch_review','branch_issue','staff_review','finance_read','finance_request','finance_review','notification_read'));

create function ocais_private.notification_absence_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='absent' and new.superseded_at is null and new.assignment_id is not null then
    perform ocais_private.notification_emit(a.patient_id,a.hospital_id,a.booking_reservation_id,a.id,'absence',
      new.id::text||':'||a.id,true,new.verified_at,new.verified_at+interval '1 day')
    from public.appointments a join ocais_private.booking_reservations b on b.id=a.booking_reservation_id
      where b.assignment_id=new.assignment_id and a.slot_date=new.work_date
        and a.deleted_at is null and a.state in ('BOOKED','CHECKED_IN');
  end if;
  return new;
end $$;
revoke all on function ocais_private.notification_absence_outbox() from public,anon,authenticated,service_role;
create trigger notification_doctor_absence after insert on ocais_private.staff_attendance_records for each row execute function ocais_private.notification_absence_outbox();

create function ocais_private.notification_security_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
declare factor public.auth_factors; instant timestamptz:=clock_timestamp();
begin
  if tg_op='DELETE' then factor:=old; else factor:=new; end if;
  if factor.portal='patient' and factor.patient_id is not null and exists(select from public.patients p where p.id=factor.patient_id) then
    perform ocais_private.notification_emit(factor.patient_id,null,null,null,'security_factor',factor.id::text||':'||tg_op,true,instant,instant+interval '7 days');
  end if;
  if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function ocais_private.notification_security_outbox() from public,anon,authenticated,service_role;
create trigger notification_security_factor after insert or delete on public.auth_factors for each row execute function ocais_private.notification_security_outbox();

create function ocais_private.notification_followup_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.appointments; zone text;
begin
  select * into a from public.appointments where id=new.appointment_id;
  select timezone into zone from public.hospitals where id=a.hospital_id;
  if a.patient_id is null or zone is null then return new; end if;
  perform ocais_private.notification_emit(a.patient_id,a.hospital_id,a.booking_reservation_id,a.id,'followup_before',a.id::text||':'||new.recommended_on,false,
    (new.recommended_on-1)::timestamp at time zone zone,new.recommended_on::timestamp at time zone zone);
  perform ocais_private.notification_emit(a.patient_id,a.hospital_id,a.booking_reservation_id,a.id,'followup_today',a.id::text||':'||new.recommended_on,false,
    new.recommended_on::timestamp at time zone zone,(new.recommended_on+1)::timestamp at time zone zone);
  return new;
end $$;
create trigger notification_followup after insert on ocais_private.consultation_followups for each row execute function ocais_private.notification_followup_outbox();
revoke all on function ocais_private.notification_followup_outbox() from public,anon,authenticated,service_role;

create function ocais_private.notification_recall_outbox()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.appointments;
begin
  select * into a from public.appointments where id=new.appointment_id;
  if a.patient_id is not null and exists(select from ocais_private.payment_entitlements e where e.appointment_id=a.id) then
    perform ocais_private.notification_emit(a.patient_id,a.hospital_id,a.booking_reservation_id,a.id,'recall',
      a.id::text||':'||new.return_order,false,new.accepted_at,new.accepted_at+interval '5 minutes');
  end if;
  return new;
end $$;
create trigger notification_verified_return after insert on ocais_private.queue_returns for each row execute function ocais_private.notification_recall_outbox();
revoke all on function ocais_private.notification_recall_outbox() from public,anon,authenticated,service_role;
