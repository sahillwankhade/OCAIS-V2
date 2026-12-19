-- Phase 7J forward correction; retain the committed notification authority migration.
create or replace function ocais_private.notification_allowed(e ocais_private.notification_events)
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
            coalesce((ocais_private.phase7d_availability(d.assignment_id,f.recommended_on)#>>'{allowed,booking}')::boolean,false)))))
    and (e.category not in ('five_ahead','three_ahead','next','called','missed','recall','delay','prepare','depart') or exists(
      select from public.appointments a join ocais_private.payment_entitlements p on p.appointment_id=a.id
      where a.id=e.appointment_id and a.state in ('BOOKED','CHECKED_IN') and a.deleted_at is null and not exists(select from ocais_private.queue_marks m where m.appointment_id=a.id and m.held)))
$$;

create or replace function public.phase7j_notifications(p_actor text,p_input jsonb)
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
        and e.due_at<=clock_timestamp() and e.expires_at>clock_timestamp() and e.suppressed_at is null and ocais_private.notification_allowed(e);
  elsif op='subscribe' then
    if not exists(select from ocais_private.notification_preferences pref where pref.patient_id=patient and pref.push) then return null; end if;
    select auth_session_id into native from public.app_sessions where token_hash=p_actor;
    device:=(p_input->>'deviceId')::uuid;
    if device is null or native is null or p_input->>'endpoint' !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?/' or length(p_input->>'endpoint')>2048
      or p_input->>'publicKey' !~ '^[A-Za-z0-9_-]{20,200}$' or p_input->>'authKey' !~ '^[A-Za-z0-9_-]{12,100}$' then return null; end if;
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
  -- Pending in-app jobs become available only when due and still authorized.
  update ocais_private.notification_jobs j set state='delivered' from ocais_private.notification_events e
    where j.channel='in_app' and j.state='pending' and j.event_id=e.id and e.patient_id=patient
      and e.due_at<=clock_timestamp() and e.expires_at>clock_timestamp() and e.suppressed_at is null and ocais_private.notification_allowed(e);
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'category',e.category,'read',e.read_at is not null,'createdAt',e.created_at,'visitId',e.appointment_id) order by e.created_at desc)
    from (select * from ocais_private.notification_events where patient_id=patient and suppressed_at is null and due_at<=clock_timestamp() and expires_at>clock_timestamp() order by created_at desc limit 100) e
    where ocais_private.notification_allowed(e)),'[]'::jsonb),
    'unread',(select count(*) from ocais_private.notification_events e where e.patient_id=patient and e.read_at is null and e.suppressed_at is null and e.due_at<=clock_timestamp() and e.expires_at>clock_timestamp() and ocais_private.notification_allowed(e)),
    'preferences',coalesce((select jsonb_build_object('language',p.language,'routine',p.routine,'push',p.push) from ocais_private.notification_preferences p where p.patient_id=patient),'{"language":"en","routine":true,"push":false}'::jsonb));
exception when invalid_text_representation or numeric_value_out_of_range or check_violation or unique_violation or not_null_violation then return null;
end $$;

create or replace function ocais_private.notification_emit(p_patient uuid,p_hospital uuid,p_reservation uuid,p_visit uuid,p_category text,p_occurrence text,p_essential boolean,p_due timestamptz,p_expiry timestamptz)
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
    values(e,'in_app','pending',coalesce(lang,'en'),p_due);
  if p_essential or exists(select from ocais_private.notification_preferences p where p.patient_id=p_patient and p.routine and p.push) then
    insert into ocais_private.notification_jobs(event_id,channel,language,due_at)
      values(e,'push',coalesce(lang,'en'),p_due);
  end if;
end $$;

create or replace function public.phase7j_delivery(p_fixture_key text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_input->>'action'; job ocais_private.notification_jobs; notice ocais_private.notification_events;
  attempt uuid; callback_ref uuid; delivery_outcome text; body text; payload jsonb; cost integer; segment_count integer;
begin
  if not ocais_private.payment_fixture(p_fixture_key) then return null; end if;
  if op='claim' then
    perform ocais_private.booking_lock();
    perform ocais_private.notification_refresh(p.id) from (select distinct patient_id as id from public.appointments
      where patient_id is not null and state in ('BOOKED','CHECKED_IN') and deleted_at is null limit 100) p;
    -- Temporary consent, availability or entitlement failures are rechecked on every claim,
    -- without making a future follow-up permanently obsolete.
    update ocais_private.notification_subscriptions sub set retired_at=clock_timestamp()
      where sub.retired_at is null and not exists(select from public.app_sessions ses
        where ses.auth_session_id=sub.native_session and ses.expires_at>clock_timestamp()
        and ocais_private.phase7d_patient_owner(ses.token_hash,false)=sub.patient_id);
    update ocais_private.notification_jobs j set state=case when e.expires_at<=clock_timestamp() then 'expired' else 'suppressed' end
      from ocais_private.notification_events e where e.id=j.event_id and j.state='pending' and (e.suppressed_at is not null or e.expires_at<=clock_timestamp());
    update ocais_private.notification_jobs set state='unknown' where state='claimed' and claimed_at<clock_timestamp()-interval '2 minutes';
    select j.* into job from ocais_private.notification_jobs j join ocais_private.notification_events e on e.id=j.event_id
      where j.channel<>'in_app' and (p_input->>'eventId' is null or j.event_id=(p_input->>'eventId')::uuid) and j.state='pending' and j.due_at<=clock_timestamp() and e.due_at<=clock_timestamp() and j.attempts<4 and e.expires_at>clock_timestamp()
      and e.suppressed_at is null and ocais_private.notification_allowed(e)
      and (j.channel<>'push' or e.essential or exists(select from ocais_private.notification_preferences pref
        join ocais_private.notification_subscriptions sub on sub.patient_id=pref.patient_id and sub.retired_at is null
        join public.app_sessions ses on ses.auth_session_id=sub.native_session and ses.expires_at>clock_timestamp()
        where pref.patient_id=e.patient_id and pref.push and pref.routine and ocais_private.phase7d_patient_owner(ses.token_hash,false)=e.patient_id))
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
    if job.state='failed' and notice.essential and notice.expires_at>clock_timestamp() and notice.suppressed_at is null and ocais_private.notification_allowed(notice) then
      if job.channel in ('push','whatsapp') then
        insert into ocais_private.notification_jobs(event_id,channel,language,due_at)
          values(notice.id,case job.channel when 'push' then 'whatsapp' else 'sms' end,job.language,clock_timestamp()) on conflict do nothing;
      else insert into ocais_private.notification_escalations values(notice.id,clock_timestamp()) on conflict do nothing; end if;
    end if;
    return jsonb_build_object('state',job.state);
  end if;
  return null;
exception when invalid_text_representation or numeric_value_out_of_range or check_violation or not_null_violation or unique_violation then return null;
end $$;

create or replace function public.phase7j_overview(p_actor text,p_portal text)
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
    'paidBookingCostPaise',case when p_portal='admin' then coalesce((select sum(cost) from (
       select max(d.cost_paise) cost from ocais_private.notification_delivery_evidence d
       join ocais_private.notification_attempts a on a.id=d.attempt_id
       join ocais_private.notification_jobs j on j.id=a.job_id
       join ocais_private.notification_events e on e.id=j.event_id
       where exists(select from ocais_private.payment_entitlements ent where ent.appointment_id=e.appointment_id)
       group by a.id) paid),0) else null end,
    'paidBookingsWithMessages',case when p_portal='admin' then (select count(distinct e.appointment_id) from ocais_private.notification_events e
       join ocais_private.payment_entitlements ent on ent.appointment_id=e.appointment_id) else null end,
    'syntheticCostPaise',case when p_portal='admin' then (select coalesce(sum(cost),0) from (select max(d.cost_paise) cost from ocais_private.notification_delivery_evidence d group by d.attempt_id) charges) else null end);
end $$;
