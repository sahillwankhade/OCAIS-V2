-- Phase 7K reporting configuration is deliberately empty until policy is approved.
create table ocais_private.reporting_policy (
  singleton boolean primary key default true check(singleton),
  minimum_cohort integer check(minimum_cohort >= 2),
  prediction_milestone text check(prediction_milestone in ('five_ahead','three_ahead','next')),
  export_lifetime interval check(export_lifetime > interval '0'),
  environment text not null check(environment in ('synthetic','approved'))
);
alter table ocais_private.reporting_policy enable row level security;
revoke all on ocais_private.reporting_policy from public,anon,authenticated,service_role;

alter table ocais_private.privileged_delegations drop constraint privileged_delegations_capability_check;
alter table ocais_private.privileged_delegations add constraint privileged_delegations_capability_check check (
  capability in ('request','review','execute','contain','appoint_request','appoint_review',
    'patient_recovery_request','patient_recovery_review','patient_history_request','patient_history_review',
    'branch_request','branch_review','branch_issue','staff_review','finance_read','finance_request','finance_review',
    'notification_read','report_read','notice_publish'));

create function ocais_private.report_period(p_period text,p_anchor date,p_start date,p_end date,p_zone text)
returns table(first_day date,last_day_exclusive date,starts_at timestamptz,ends_at timestamptz)
language plpgsql stable set search_path='' as $$
declare anchor date;
begin
  if p_zone is null or not exists(select from pg_catalog.pg_timezone_names where name=p_zone) then return; end if;
  anchor:=coalesce(p_anchor,(statement_timestamp() at time zone p_zone)::date);
  if not isfinite(anchor) or anchor not between date '1900-01-01' and date '2199-12-31' then return; end if;
  case p_period
    when 'today' then first_day:=(statement_timestamp() at time zone p_zone)::date; last_day_exclusive:=first_day+1;
    when 'daily' then first_day:=anchor; last_day_exclusive:=anchor+1;
    when 'weekly' then first_day:=date_trunc('week',anchor::timestamp)::date; last_day_exclusive:=first_day+7;
    when 'monthly' then first_day:=date_trunc('month',anchor::timestamp)::date; last_day_exclusive:=(first_day+interval '1 month')::date;
    when 'yearly' then first_day:=date_trunc('year',anchor::timestamp)::date; last_day_exclusive:=(first_day+interval '1 year')::date;
    when 'custom' then
      if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
        or p_start not between date '1900-01-01' and date '2199-12-31'
        or p_end not between p_start and p_start+365 then return; end if;
      first_day:=p_start; last_day_exclusive:=p_end+1;
    else return;
  end case;
  starts_at:=first_day::timestamp at time zone p_zone;
  ends_at:=last_day_exclusive::timestamp at time zone p_zone;
  return next;
end $$;

create function ocais_private.report_distribution(samples numeric[],population bigint)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('valid',count(*),'missing',population-count(*),'mean',round(avg(sample),2),
    'median',round(percentile_cont(0.5) within group(order by sample)::numeric,2),
    'p90',round(percentile_cont(0.9) within group(order by sample)::numeric,2),
    'under15',count(*) filter(where sample<15),'from15To29',count(*) filter(where sample>=15 and sample<30),
    'from30To59',count(*) filter(where sample>=30 and sample<60),'atLeast60',count(*) filter(where sample>=60))
  from unnest(samples) sample where sample is not null
$$;

create index phase7k_appointment_period on public.appointments(slot_date,hospital_id,doctor_id) where deleted_at is null;
create index phase7k_journal_period on ocais_private.finance_journals(occurred_at,hospital_id);
create index phase7k_notification_period on ocais_private.notification_events(created_at,hospital_id);


create table ocais_private.hospital_finance_report_grants (
  grant_id uuid primary key references public.staff_role_grants(id),
  evidence uuid not null references public.audit_logs(id),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
alter table ocais_private.hospital_finance_report_grants enable row level security;
revoke all on ocais_private.hospital_finance_report_grants from public,anon,authenticated,service_role;
create function ocais_private.report_scope(p_actor text,p_portal text,p_input jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare context jsonb; proof uuid[]; hospital uuid; doctor uuid; department uuid;
  kind text:=coalesce(p_input->>'kind','operations');
begin
  if p_portal='admin' then
    proof:=ocais_private.finance_actor(p_actor,case kind when 'finance' then 'finance_read'
      when 'notifications' then 'notification_read' else 'report_read' end,false);
    if proof is null or kind not in ('operations','finance','notifications','onboarding') then return null; end if;
    context:=jsonb_build_object('actorId',proof[4],'role','platform','version',proof[3]);
    hospital:=(p_input->>'hospital')::uuid;
  elsif p_portal='hospital' then
    context:=ocais_private.consultation_staff_context(p_actor);
    if context is null or context->>'role' not in ('admin','doctor','receptionist') then return null; end if;
    hospital:=(context->>'hospitalId')::uuid;
    if p_input ? 'hospital' and (p_input->>'hospital')::uuid is distinct from hospital then return null; end if;
    if kind='finance' and context->>'role'='admin' then
      if not exists(select from ocais_private.hospital_finance_report_grants f where
        f.grant_id=(context->>'grantId')::uuid and f.revoked_at is null and f.expires_at>clock_timestamp())
        then return null; end if;
    elsif kind='finance' and context->>'role'='receptionist' then
      if not exists(select from ocais_private.desk_cash_hospitals d where d.hospital_id=hospital and d.revoked_at is null and d.expires_at>clock_timestamp())
        or not exists(select from ocais_private.desk_cash_collectors d where d.hospital_id=hospital and d.actor=(context->>'actorId')::uuid
          and d.revoked_at is null and d.expires_at>clock_timestamp()) then return null; end if;
    elsif kind<>'operations' then return null;
    end if;
    if context->>'role'='doctor' then
      doctor:=(context->>'doctorId')::uuid;
      if doctor is null or not exists(select from ocais_private.staff_assignments a
          where a.grant_id=(context->>'grantId')::uuid and a.hospital_id=hospital and a.active and a.role='doctor')
        or p_input ? 'doctor' and (p_input->>'doctor')::uuid is distinct from doctor then return null; end if;
    end if;
    if context->>'role'='receptionist' and (p_input ? 'doctor' or p_input ? 'department') then return null; end if;
  else return null;
  end if;
  if hospital is not null and not exists(select from public.hospitals h where h.id=hospital and h.deleted_at is null) then return null; end if;
  doctor:=coalesce(doctor,(p_input->>'doctor')::uuid);
  department:=(p_input->>'department')::uuid;
  if (doctor is not null or department is not null) and kind<>'operations' then return null; end if;
  if doctor is not null and not exists(select from public.doctors d where d.id=doctor and (hospital is null or d.hospital_id=hospital)) then return null; end if;
  if department is not null and not exists(select from ocais_private.staff_departments d where d.id=department and (hospital is null or d.hospital_id=hospital)) then return null; end if;
  return jsonb_build_object('actor',context->>'actorId','role',context->>'role',
    'authority',coalesce(context->>'grantId',context->>'version'),'hospital',hospital,'doctor',doctor,'department',department,'kind',kind);
end $$;

revoke all on function ocais_private.report_period(text,date,date,date,text),
  ocais_private.report_distribution(numeric[],bigint),ocais_private.report_scope(text,text,jsonb)
  from public,anon,authenticated,service_role;


create table ocais_private.report_prediction_observations (
  appointment_id uuid primary key references public.appointments(id),
  sampled_at timestamptz not null,
  milestone text not null check(milestone in ('five_ahead','three_ahead','next')),
  model integer,
  earliest timestamptz,
  latest timestamptz,
  freshness text not null check(freshness in ('available','stale','unavailable')),
  actual_call timestamptz,
  check((earliest is null and latest is null) or (earliest is not null and latest is not null and earliest<=latest)),
  check(actual_call is null or actual_call>=sampled_at)
);
alter table ocais_private.report_prediction_observations enable row level security;
revoke all on ocais_private.report_prediction_observations from public,anon,authenticated,service_role;

create function ocais_private.report_prediction_sample()
returns trigger language plpgsql set search_path='' as $$
declare configured text; reservation ocais_private.booking_reservations; estimate jsonb; item jsonb;
  earliest timestamptz; latest timestamptz; freshness text;
begin
  select prediction_milestone into configured from ocais_private.reporting_policy;
  if new.category is distinct from configured or new.reservation_id is null or new.appointment_id is null
    or exists(select from ocais_private.report_prediction_observations where appointment_id=new.appointment_id) then return new; end if;
  select * into reservation from ocais_private.booking_reservations where id=new.reservation_id and appointment_id=new.appointment_id;
  if not found then return new; end if;
  estimate:=ocais_private.queue_estimate(reservation.hospital_id,reservation.doctor_id,reservation.assignment_id,reservation.service_date,new.due_at);
  select value into item from jsonb_array_elements(estimate->'rows') where value->>'id'=new.appointment_id::text;
  earliest:=(item->>'earliest')::timestamptz;
  latest:=(item->>'latest')::timestamptz;
  freshness:=case when (estimate->>'asOf')::timestamptz<new.due_at then 'stale'
    when earliest is not null and latest is not null then 'available' else 'unavailable' end;
  insert into ocais_private.report_prediction_observations(appointment_id,sampled_at,milestone,model,earliest,latest,freshness)
    values(new.appointment_id,new.due_at,configured,(estimate->>'model')::integer,earliest,latest,freshness) on conflict do nothing;
  return new;
end $$;
create trigger report_prediction_sample after insert on ocais_private.notification_events
  for each row when (new.category in ('five_ahead','three_ahead','next')) execute function ocais_private.report_prediction_sample();

create function ocais_private.report_prediction_call()
returns trigger language plpgsql set search_path='' as $$
begin
  update ocais_private.report_prediction_observations o set actual_call=new.called_at
    where o.appointment_id=new.appointment_id and o.actual_call is null and new.called_at>=o.sampled_at;
  return new;
end $$;
create trigger report_prediction_call after insert or update of called_at on ocais_private.queue_marks
  for each row when (new.called_at is not null) execute function ocais_private.report_prediction_call();

create function ocais_private.report_prediction(p_ids uuid[])
returns jsonb language sql stable set search_path='' as $$
  with observations as (
    select o.*,case when o.freshness='available' and o.actual_call is not null then
      abs(extract(epoch from(o.actual_call-(o.earliest+(o.latest-o.earliest)/2)))/60) end error
    from ocais_private.report_prediction_observations o
    join ocais_private.reporting_policy p on p.prediction_milestone=o.milestone
    where o.appointment_id=any(p_ids)
  ), metrics as (
    select count(*) samples,count(*) filter(where freshness='available') available,
      count(*) filter(where freshness='stale') stale,count(*) filter(where freshness='unavailable') unavailable,
      count(error) evaluated,count(*) filter(where error is not null and actual_call between earliest and latest) covered,
      ocais_private.report_distribution(array_agg(error),count(*)) errors
    from observations
  )
  select case when coalesce(m.samples>=p.minimum_cohort,false) then jsonb_build_object(
    'samples',m.samples,'available',m.available,'stale',m.stale,'unavailable',m.unavailable,'milestone',p.prediction_milestone,
    'evaluated',case when m.evaluated>=p.minimum_cohort then m.evaluated end,
    'coveragePercent',case when m.evaluated>=p.minimum_cohort then round(100.0*m.covered/nullif(m.evaluated,0),2) end,
    'midpointErrorMinutes',case when m.evaluated>=p.minimum_cohort then m.errors end)
    else jsonb_build_object('status','insufficient_data') end from metrics m left join ocais_private.reporting_policy p on true
$$;
revoke all on function ocais_private.report_prediction_sample(),ocais_private.report_prediction_call(),
  ocais_private.report_prediction(uuid[]) from public,anon,authenticated,service_role;
create function ocais_private.report_operations(scope jsonb,p_first date,p_end date,p_asof timestamptz)
returns jsonb language sql stable set search_path='' as $$
with limits as (
  select (scope->>'hospital')::uuid hospital,(scope->>'doctor')::uuid doctor,(scope->>'department')::uuid department,
    (scope->>'actor')::uuid actor,coalesce(scope->>'role'='receptionist',false) receptionist
), visits as materialized (
  select a.id,a.state,a.is_walk_in,a.created_at booked,v.arrived_at,c.started_at,c.finished_at,
    h.timezone,r.amount_paise,r.disruption_at,
    exists(select from ocais_private.payment_intents i join ocais_private.payment_fulfilments f on f.intent_id=i.id
      where i.upgrade_visit_id=a.id and f.committed_at<=p_asof) upgraded,
    coalesce(m.missed,false) or exists(select from ocais_private.notification_events n where n.appointment_id=a.id and n.category='missed') missed,
    (select count(*) from ocais_private.queue_returns q where q.appointment_id=a.id and q.accepted_at<=p_asof) returns
  from public.appointments a cross join limits l
  join public.hospitals h on h.id=a.hospital_id
  left join ocais_private.booking_reservations r on r.id=a.booking_reservation_id
  left join ocais_private.desk_arrivals v on v.appointment_id=a.id and v.arrived_at<=p_asof
  left join ocais_private.consultations c on c.appointment_id=a.id and c.started_at<=p_asof
  left join ocais_private.queue_marks m on m.appointment_id=a.id
  where a.deleted_at is null and a.created_at<=p_asof and a.slot_date>=p_first and a.slot_date<p_end
    and (l.hospital is null or a.hospital_id=l.hospital)
    and (l.doctor is null or a.doctor_id=l.doctor)
    and (l.department is null or exists (
      select from public.staff_role_grants g join ocais_private.staff_employment_history e on e.membership_id=g.membership_id
      where g.doctor_id=a.doctor_id and g.hospital_id=a.hospital_id and e.hospital_id=a.hospital_id
        and e.department_id=l.department and e.joining_date<=a.slot_date and (e.end_date is null or a.slot_date<=e.end_date)
        and e.effective_from<(a.slot_date+1)::timestamp at time zone h.timezone
        and (e.effective_to is null or e.effective_to>a.slot_date::timestamp at time zone h.timezone)))
    and (not l.receptionist or v.actor=l.actor or c.started_by=l.actor or c.finished_by=l.actor
      or exists(select from ocais_private.booking_events ev where ev.reservation_id=r.id
        and ev.actor=l.actor and ev.occurred_at<=p_asof))
), buckets as (
  select 'bookingHour' series,extract(hour from booked at time zone timezone)::int bucket,count(*) n from visits group by 1,2
  union all select 'bookingWeekday',extract(isodow from booked at time zone timezone)::int,count(*) from visits group by 1,2
  union all select 'arrivalHour',extract(hour from arrived_at at time zone timezone)::int,count(*) from visits where arrived_at is not null group by 1,2
), cohort as (
  select (select minimum_cohort from ocais_private.reporting_policy) floor, count(*) n from visits
), totals as (
  select jsonb_build_object(
    'confirmed',count(*),'active',count(*) filter(where state in ('BOOKED','CHECKED_IN','IN_CONSULT')),
    'completed',count(*) filter(where finished_at<=p_asof),
    'cancelled',count(*) filter(where state='CANCELLED' and disruption_at is null),
    'noShows',count(*) filter(where state='NO_SHOW'),'disrupted',count(*) filter(where disruption_at is not null),
    'missedVisits',count(*) filter(where missed),'returnedVisits',count(*) filter(where returns>0),
    'returnEvents',coalesce(sum(returns),0),'walkIn',count(*) filter(where is_walk_in),
    'online',count(*) filter(where not is_walk_in),'paidAtBooking',count(*) filter(where amount_paise>0),
    'regularAtBooking',count(*) filter(where amount_paise=0),'unclassifiedBooking',count(*) filter(where amount_paise is null),
    'verifiedUpgrades',count(*) filter(where upgraded),
    'verifiedArrivals',count(arrived_at)
  ) value,
  jsonb_build_object(
    'bookingToArrival',ocais_private.report_distribution(array_agg(extract(epoch from(arrived_at-booked))/60)
      filter(where arrived_at>=booked),count(*)),
    'bookingToEntry',ocais_private.report_distribution(array_agg(extract(epoch from(started_at-booked))/60)
      filter(where started_at>=booked),count(*)),
    'arrivalToEntry',ocais_private.report_distribution(array_agg(extract(epoch from(started_at-arrived_at))/60)
      filter(where started_at>=arrived_at),count(*)),
    'consultation',ocais_private.report_distribution(array_agg(extract(epoch from(finished_at-started_at))/60)
      filter(where finished_at>=started_at and finished_at<=p_asof),count(*))
  ) duration
  from visits
)
select jsonb_build_object(
  'totals',case when l.receptionist then jsonb_build_object('visitsWithOwnActivity',c.n)
    when l.hospital is not null or c.n=0 or c.n>=c.floor then t.value end,
  'durationMinutes',case when not l.receptionist and c.floor is not null and c.n>=c.floor
        then (select jsonb_object_agg(key,case when (value->>'valid')::integer>=c.floor and not exists(
      select from jsonb_each_text(value) bin where bin.key in ('missing','under15','from15To29','from30To59','atLeast60')
        and bin.value::numeric between 1 and c.floor-1) then value end) from jsonb_each(t.duration)) end,
  'rush',case when not l.receptionist and c.floor is not null and c.n>=c.floor then
    (select jsonb_object_agg(series,bin) from (
      select series,jsonb_agg(jsonb_build_object('bucket',bucket,'count',n) order by bucket) bin
      from buckets group by series having min(n)>=c.floor
    ) keep) end,
  'prediction',case when not l.receptionist then ocais_private.report_prediction((select array_agg(id) from visits)) end,
  'suppression',case when c.floor is null then 'policy_required' else 'small_cohort' end
) from cohort c cross join totals t cross join limits l
$$;

create function ocais_private.report_finance(scope jsonb,p_start timestamptz,p_end timestamptz)
returns jsonb language sql stable set search_path='' as $$
with facts as (
  select j.purpose,j.source_id,p.account,p.debit,p.credit,j.occurred_at,j.hospital_id
  from ocais_private.finance_journals j join ocais_private.finance_postings p on p.journal_id=j.id
  where j.occurred_at<p_end and (scope->>'hospital' is null or j.hospital_id=(scope->>'hospital')::uuid)
), movement as (
  select purpose,account,sum(debit) debit,sum(credit) credit from facts
  where occurred_at>=p_start group by purpose,account
), digital as (
  select c.amount_paise,c.received_at from ocais_private.payment_captures c
  join ocais_private.payment_attempts a on a.id=c.attempt_id join ocais_private.payment_intents i on i.id=a.intent_id
  where c.provider<>'cash' and (scope->>'hospital' is null or i.hospital_id=(scope->>'hospital')::uuid)
    and not exists(select from ocais_private.unmatched_payment_resolutions r where r.capture_id=c.id)
  union all
  select u.amount_paise,u.received_at from ocais_private.payment_unmatched u
  left join ocais_private.unmatched_payment_resolutions r on r.unmatched_id=u.id
  left join ocais_private.payment_captures c on c.id=r.capture_id
  left join ocais_private.payment_attempts a on a.id=c.attempt_id
  left join ocais_private.payment_intents i on i.id=a.intent_id
  where scope->>'hospital' is null or i.hospital_id=(scope->>'hospital')::uuid
), fulfilled as (
  select f.appointment_id,a.is_walk_in,i.upgrade_visit_id from ocais_private.payment_fulfilments f
  join ocais_private.payment_intents i on i.id=f.intent_id join public.appointments a on a.id=f.appointment_id
  where (scope->>'hospital' is null or i.hospital_id=(scope->>'hospital')::uuid)
    and f.committed_at>=p_start and f.committed_at<p_end
)
select jsonb_build_object('unit','INR paise',
  'capturedUpiPaise',coalesce((select sum(amount_paise) from digital where received_at>=p_start and received_at<p_end),0),
  'settledProviderPaise',coalesce((select sum(debit) from movement where account='bank' and purpose='settlement'),0),
  'remittedCashPaise',coalesce((select sum(debit) from movement where account='bank' and purpose='remittance'),0),
  'completedRefundPaise',coalesce((select sum(credit) from movement where account='bank' and purpose='refund_completion'),0),
  'accruedServicePaise',coalesce((select sum(credit-debit) from movement where account='service_proceeds'),0),
  'paidOnline', (select count(distinct appointment_id) from fulfilled where not is_walk_in and upgrade_visit_id is null),
  'paidWalkIn', (select count(distinct appointment_id) from fulfilled where is_walk_in and upgrade_visit_id is null),
  'paidUpgrades', (select count(distinct appointment_id) from fulfilled where upgrade_visit_id is not null),
  'providerFeePaise',null,'taxClassification',null,'reconciledNetPaise',null,
  'supportBacklog',coalesce((select jsonb_agg(to_jsonb(q) order by status) from (
    select c.status,count(*) count,
      count(*) filter(where c.status<>'closed' and c.created_at<p_end-interval '7 days') as "olderThanSevenDays"
    from ocais_private.payment_cases c left join ocais_private.payment_intents i on i.id=c.intent_id
    where c.created_at<p_end and (scope->>'hospital' is null or i.hospital_id=(scope->>'hospital')::uuid)
    group by c.status
  ) q),'[]'::jsonb),
  'capturedCashPaise',coalesce((select sum(debit) from movement where account='cash_due' and purpose in ('unapplied_cash','service_fulfilment')),0),
  'hospitalCashOutstandingPaise',coalesce((select sum(debit-credit) from facts where account='cash_due'),0),
  'unappliedBalancePaise',coalesce((select sum(credit-debit) from facts where account='unapplied'),0),
  'refundObligationsPaise',coalesce((select sum(credit-debit) from facts where account='refund_payable'),0),
  'movements',coalesce((select jsonb_agg(to_jsonb(m) order by purpose,account) from movement m),'[]'::jsonb))
$$;

create function ocais_private.report_notifications(scope jsonb,p_start timestamptz,p_end timestamptz)
returns jsonb language sql stable set search_path='' as $$
with events as materialized (
  select e.id,e.appointment_id from ocais_private.notification_events e
  where e.created_at>=p_start and e.created_at<p_end and (scope->>'hospital' is null or e.hospital_id=(scope->>'hospital')::uuid)
), attempts as (
  select j.channel,j.state,a.id,a.sequence,e.id event_id,
    exists(select from ocais_private.payment_entitlements p where p.appointment_id=e.appointment_id) paid,
    d.accepted,d.delivered,d.permanent,d.cost
  from events e join ocais_private.notification_jobs j on j.event_id=e.id
  join ocais_private.notification_attempts a on a.job_id=j.id
  left join lateral (
    select bool_or(outcome in ('accepted','delivered')) accepted,bool_or(outcome='delivered') delivered,bool_or(outcome='permanent') permanent,
      max(cost_paise) filter(where environment='synthetic') cost
    from ocais_private.notification_delivery_evidence d where d.attempt_id=a.id
  ) d on true
)
select jsonb_build_object('logical', (select count(*) from events),
  'escalated',(select count(*) from events join ocais_private.notification_escalations e on e.event_id=events.id),
  'paidBookings',(select count(distinct e.appointment_id) from events e
    join ocais_private.payment_entitlements p on p.appointment_id=e.appointment_id),
  'paidSyntheticPaise',coalesce((select sum(cost) from attempts where paid),0),
  'channels',coalesce((select jsonb_agg(to_jsonb(v) order by channel) from (
    select channel,count(*) submitted,count(*) filter(where accepted) accepted,
      count(*) filter(where delivered) delivered,count(*) filter(where sequence>1) retries,
      count(distinct event_id) filter(where state='unknown') unknown,
      count(*) filter(where permanent) failed,
      count(*) filter(where channel='sms') fallback,coalesce(sum(cost),0) "syntheticPaise"
    from attempts group by channel
  ) v),'[]'::jsonb))
$$;


create function ocais_private.report_staffing(scope jsonb,p_first date,p_end date,p_asof timestamptz)
returns jsonb language sql stable set search_path='' as $$
with authority as (
  select (scope->>'hospital')::uuid hospital,(scope->>'doctor')::uuid doctor,(scope->>'department')::uuid department
), dates as (
  select p_first+i as day from generate_series(0,p_end-p_first-1) i
), shifts as materialized (
  select h.id hospital,h.timezone,s.assignment_id,g.doctor_id,d.day,s.cabin_reference,
    (d.day+min(s.starts_at)) at time zone h.timezone starts_at,
    (d.day+max(s.ends_at)) at time zone h.timezone ends_at,
    range_agg(tstzrange((d.day+s.starts_at) at time zone h.timezone,(d.day+s.ends_at) at time zone h.timezone,'[)')) duty
  from authority x
  join public.hospitals h on h.id=x.hospital
  join ocais_private.staff_schedule_periods s on s.hospital_id=h.id
  join ocais_private.staff_assignments a on a.id=s.assignment_id and a.hospital_id=h.id
  join public.staff_role_grants g on g.id=a.grant_id and g.hospital_id=h.id
  join dates d on d.day>=s.effective_from and (s.effective_to is null or d.day<=s.effective_to)
    and d.day<=(p_asof at time zone h.timezone)::date and extract(isodow from d.day)::smallint=any(s.weekdays)
  where (s.active or s.ended_at>d.day::timestamp at time zone h.timezone)
    and (x.doctor is null or g.doctor_id=x.doctor)
    and (x.department is null or exists(select from ocais_private.staff_employment_history e
      where e.hospital_id=h.id and e.membership_id=a.membership_id and e.department_id=x.department
        and e.effective_from<(d.day+1)::timestamp at time zone h.timezone
        and (e.effective_to is null or e.effective_to>d.day::timestamp at time zone h.timezone)))
    and not exists(select from ocais_private.staff_schedule_exceptions e where e.hospital_id=h.id
      and e.exception_date=d.day and (e.assignment_id is null or e.assignment_id=s.assignment_id) and e.closed and e.active)
  group by h.id,s.assignment_id,g.doctor_id,d.day,s.cabin_reference
), work as (
  select s.hospital,s.assignment_id,s.day,range_agg(r) duty from shifts s cross join lateral unnest(s.duty) r
  group by s.hospital,s.assignment_id,s.day
), attendance as (
  select w.*,exists(select from ocais_private.staff_attendance_records a
     where a.hospital_id=w.hospital and a.assignment_id=w.assignment_id and a.work_date=w.day
       and a.superseded_at is null and a.verified_at<=p_asof and a.status='present') verified,
    exists(select from ocais_private.staff_leave_requests l where l.hospital_id=w.hospital and l.assignment_id=w.assignment_id
      and l.state='approved' and w.day between l.starts_on and l.ends_on and l.decided_at<=p_asof) approved_leave,
    exists(select from ocais_private.staff_attendance_records a
     where a.hospital_id=w.hospital and a.assignment_id=w.assignment_id and a.work_date=w.day
       and a.superseded_at is null and a.verified_at<=p_asof and a.status='absent') absent
  from work w
), capacity as (
  select d.*,p.max_visits,p.walkin_percent,coalesce(visits.confirmed,0) confirmed,
    coalesce(visits.walkin,0) walkin,coalesce(holds.outstanding,0) outstanding,coalesce(holds.walkin,0) held_walkin
  from (select distinct hospital,assignment_id,doctor_id,day,timezone from shifts where doctor_id is not null) d
  left join lateral (
    select p.max_visits,p.walkin_percent from ocais_private.staff_policy_versions p where p.hospital_id=d.hospital
      and (p.assignment_id=d.assignment_id or p.assignment_id is null)
      and p.created_at<least((d.day+1)::timestamp at time zone d.timezone,p_asof)
      and (p.superseded_at is null or p.superseded_at>=least((d.day+1)::timestamp at time zone d.timezone,p_asof))
    order by p.assignment_id nulls last,p.revision desc limit 1
  ) p on true
  left join lateral (
    select count(*) confirmed,count(*) filter(where a.is_walk_in) walkin from public.appointments a
    where a.hospital_id=d.hospital and a.doctor_id=d.doctor_id and a.slot_date=d.day and a.deleted_at is null and a.created_at<=p_asof
  ) visits on true
  left join lateral (
    select count(*) outstanding,count(*) filter(where r.lane='walkin') walkin from ocais_private.booking_reservations r
    where r.hospital_id=d.hospital and r.assignment_id=d.assignment_id and r.service_date=d.day and r.expires_at>p_asof
      and r.created_at<=p_asof and r.state in ('reserved','reconcile')
  ) holds on true
), occupied as (
  select s.hospital,s.cabin_reference,range_agg(r) occupied
  from shifts s join ocais_private.consultations c on c.assignment_id=s.assignment_id and c.hospital_id=s.hospital
    and c.started_at<s.ends_at and least(coalesce(c.finished_at,p_asof),p_asof)>s.starts_at
  cross join lateral unnest(s.duty * tstzmultirange(tstzrange(c.started_at,least(coalesce(c.finished_at,p_asof),p_asof),'[)'))) r
  where nullif(s.cabin_reference,'') is not null group by 1,2
), availability as (
  select s.hospital,s.cabin_reference,range_agg(r) available from shifts s cross join lateral unnest(s.duty) r
  where nullif(s.cabin_reference,'') is not null group by 1,2
)
select jsonb_build_object(
  'scheduleStatus',case when not exists(select from shifts) then 'insufficient_data' else 'recorded' end,
  'scheduledDutyMinutes',coalesce((select round(sum(extract(epoch from(upper(r)-lower(r)))/60),2)
    from attendance a cross join lateral unnest(a.duty) r),0),
  'verifiedScheduledDutyMinutes',coalesce((select round(sum(extract(epoch from(upper(r)-lower(r)))/60),2)
    from attendance a cross join lateral unnest(a.duty) r where a.verified),0),
  'approvedLeaveDays', (select count(*) from attendance where approved_leave),
  'verifiedAbsenceDays', (select count(*) from attendance where absent),
  'capacityDays',(select count(max_visits) from capacity),
  'approvedCapacity',(select sum(max_visits) from capacity),
  'confirmedCapacityUse',(select coalesce(sum(confirmed),0) from capacity),
  'outstandingReservations',(select coalesce(sum(outstanding),0) from capacity),
  'availableGeneral',(select sum(greatest(0,max_visits-ceil(max_visits*walkin_percent/100.0)-(confirmed-walkin)-(outstanding-held_walkin)))
    from capacity where max_visits is not null),
  'availableProtectedWalkIn',(select sum(greatest(0,ceil(max_visits*walkin_percent/100.0)-walkin-held_walkin)) from capacity where max_visits is not null),
  'availableCabinMinutes',(select round(sum(extract(epoch from(upper(r)-lower(r)))/60),2) from availability a cross join lateral unnest(a.available) r),
  'occupiedCabinMinutes',(select round(sum(extract(epoch from(upper(r)-lower(r)))/60),2) from occupied a cross join lateral unnest(a.occupied) r)
)
$$;
revoke all on function ocais_private.report_staffing(jsonb,date,date,timestamptz) from public,anon,authenticated,service_role;
create function public.phase7k_report(p_actor text,p_portal text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare scope jsonb; period record; zone text; facts jsonb; asof timestamptz:=statement_timestamp();
begin
  scope:=ocais_private.report_scope(p_actor,p_portal,p_input);
  if scope is null then return null; end if;
  if coalesce(p_input->>'period','today')='custom' and p_input ? 'anchor'
    or coalesce(p_input->>'period','today')<>'custom' and (p_input ? 'start' or p_input ? 'end') then return null; end if;
  zone:=case when scope->>'hospital' is null then 'Asia/Kolkata' else
    (select timezone from public.hospitals where id=(scope->>'hospital')::uuid) end;
  select * into period from ocais_private.report_period(
    coalesce(p_input->>'period',case when p_portal='admin' and scope->>'kind'='finance' then 'monthly' else 'today' end),
    (p_input->>'anchor')::date,(p_input->>'start')::date,(p_input->>'end')::date,zone);
  if not found then return null; end if;
  case scope->>'kind'
    when 'operations' then
      facts:=ocais_private.report_operations(scope,period.first_day,period.last_day_exclusive,asof);
      if scope->>'role'<>'receptionist' and scope->>'hospital' is not null then
        facts:=facts||jsonb_build_object('staffing',ocais_private.report_staffing(scope,period.first_day,period.last_day_exclusive,asof));
      end if;
    when 'finance' then
      if scope->>'role'='receptionist' then
        select jsonb_build_object('unit','INR paise','capturedCashPaise',coalesce(sum(c.amount_paise),0),'cashCollections',count(*))
        into facts from ocais_private.payment_captures c
        join ocais_private.payment_attempts a on a.id=c.attempt_id
        join ocais_private.payment_intents i on i.id=a.intent_id
        where c.provider='cash' and i.payer_role='receptionist' and i.payer=(scope->>'actor')::uuid
          and i.hospital_id=(scope->>'hospital')::uuid and c.received_at>=period.starts_at and c.received_at<least(period.ends_at,asof);
      else
        facts:=ocais_private.report_finance(scope,period.starts_at,least(period.ends_at,asof));
      end if;
    when 'notifications' then facts:=ocais_private.report_notifications(scope,period.starts_at,least(period.ends_at,asof));
    when 'onboarding' then
      facts:=jsonb_build_object('stages',coalesce((select jsonb_agg(to_jsonb(b) order by stage,status) from (
          select stage,status,count(*) from ocais_private.branch_cases c where c.created_at>=period.starts_at
            and c.created_at<least(period.ends_at,asof) and (scope->>'hospital' is null or c.id=(scope->>'hospital')::uuid)
          group by stage,status
        ) b),'[]'::jsonb));
  end case;
  return jsonb_build_object('definition','report-7k-v1','scope',scope-'actor'-'authority','zone',zone,
    'start',period.first_day,'endExclusive',period.last_day_exclusive,
    'startsAt',period.starts_at,'endsAt',period.ends_at,'asOf',asof,'data',facts,
    'options',jsonb_build_object(
      'hospitals',case when p_portal='admin' then (select jsonb_agg(to_jsonb(h)) from (
        select id,name from public.hospitals where deleted_at is null order by name,id limit 200
      ) h) end,
      'doctors',case when scope->>'role' in ('admin','platform') and scope->>'hospital' is not null and scope->>'kind'='operations'
        then (select jsonb_agg(to_jsonb(d)) from (select id,full_name name from public.doctors
          where hospital_id=(scope->>'hospital')::uuid and deleted_at is null order by full_name,id limit 200) d) end,
      'departments',case when scope->>'role' in ('admin','platform') and scope->>'hospital' is not null and scope->>'kind'='operations'
        then (select jsonb_agg(to_jsonb(d)) from (select id,name from ocais_private.staff_departments
          where hospital_id=(scope->>'hospital')::uuid order by name,id limit 200) d) end));
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return null;
end $$;

revoke all on function ocais_private.report_operations(jsonb,date,date,timestamptz),
  ocais_private.report_finance(jsonb,timestamptz,timestamptz),
  ocais_private.report_notifications(jsonb,timestamptz,timestamptz),
  public.phase7k_report(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7k_report(text,text,jsonb) to service_role;

create table ocais_private.report_exports (
  id uuid primary key default gen_random_uuid(),
  request uuid not null,
  actor uuid not null,
  session_key text not null,
  portal text not null check(portal in ('admin','hospital')),
  scope jsonb not null,
  filters jsonb not null,
  snapshot jsonb not null,
  format text not null check(format in ('pdf','csv','xlsx')),
  language text not null check(language in ('en','hi','mr')),
  field_set text not null default 'aggregate-v1',
  minimum_cohort integer not null,
  environment text not null,
  status text not null default 'requested' check(status in ('requested','ready')),
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  generated_at timestamptz,
  unique(session_key,request)
);
alter table ocais_private.report_exports enable row level security;
revoke all on ocais_private.report_exports from public,anon,authenticated,service_role;

create function public.phase7k_export(p_actor text,p_portal text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job ocais_private.report_exports; scope jsonb; snap jsonb; policy ocais_private.reporting_policy;
  action text:=p_input->>'action'; filters jsonb:=p_input->'filters'; req uuid:=(p_input->>'request')::uuid;
begin
  select * into policy from ocais_private.reporting_policy;
  if policy.export_lifetime is null or policy.minimum_cohort is null
    or (policy.environment='synthetic' and p_input->>'localFixture' is distinct from 'true') then return null; end if;
  if action='request' then
    if req is null or p_input->>'format' not in ('pdf','csv','xlsx') or p_input->>'language' not in ('en','hi','mr')
      or jsonb_typeof(filters) is distinct from 'object' then return null; end if;
    scope:=ocais_private.report_scope(p_actor,p_portal,filters);
    if scope is null then return null; end if;
    snap:=public.phase7k_report(p_actor,p_portal,filters)-'options';
    if snap is null then return null; end if;
    insert into ocais_private.report_exports(request,actor,session_key,portal,scope,filters,snapshot,format,language,minimum_cohort,environment,expires_at)
    values(req,(scope->>'actor')::uuid,p_actor,p_portal,scope,filters,snap,p_input->>'format',p_input->>'language',policy.minimum_cohort,policy.environment,
      statement_timestamp()+policy.export_lifetime)
    on conflict(session_key,request) do nothing;
    select * into job from ocais_private.report_exports where session_key=p_actor and request=req;
    if job.filters is distinct from filters or job.format is distinct from p_input->>'format'
      or job.language is distinct from p_input->>'language' then return null; end if;
  elsif action in ('generate','download') then
    select * into job from ocais_private.report_exports where id=(p_input->>'id')::uuid
      and session_key=p_actor and portal=p_portal for update;
  else return null;
  end if;
  if job.expires_at is null or job.expires_at<=clock_timestamp() or job.portal<>p_portal
    or job.minimum_cohort<>policy.minimum_cohort or job.environment<>policy.environment then return null; end if;
  scope:=ocais_private.report_scope(p_actor,p_portal,job.filters);
  if scope is null or scope is distinct from job.scope then return null; end if;
  if action='generate' then
    update ocais_private.report_exports set status='ready',generated_at=coalesce(generated_at,clock_timestamp()) where id=job.id returning * into job;
  elsif action='download' then
    if job.status<>'ready' then return null; end if;
    return jsonb_build_object('snapshot',job.snapshot,'format',job.format,'language',job.language,
      'generatedAt',job.generated_at,'expiresAt',job.expires_at);
  end if;
  return jsonb_build_object('id',job.id,'status',job.status,'expiresAt',job.expires_at);
exception when invalid_text_representation or not_null_violation then return null;
end $$;

create table ocais_private.report_summary_versions (
  hospital_id uuid not null references public.hospitals(id),
  period text not null check(period in ('daily','monthly')),
  starts_on date not null,
  definition text not null,
  revision integer not null,
  as_of timestamptz not null,
  timezone text not null,
  snapshot jsonb not null,
  primary key(hospital_id,period,starts_on,definition,revision)
);
alter table ocais_private.report_summary_versions enable row level security;
revoke all on ocais_private.report_summary_versions from public,anon,authenticated,service_role;

-- An existing local scheduler may invoke this dedicated authority. Each run is
-- bounded and uses one statement snapshot. Changed results append a revision.
create function public.phase7k_summarize(p_hospital uuid,p_period text,p_anchor date)
returns integer language plpgsql security definer set search_path='' as $$
declare h public.hospitals; report_window record; prior ocais_private.report_summary_versions; snap jsonb;
  asof timestamptz:=statement_timestamp();
begin
  if p_period is null or p_period not in ('daily','monthly') or p_anchor is null then return null; end if;
  select * into h from public.hospitals where id=p_hospital and deleted_at is null;
  if not found then return null; end if;
  select * into report_window from ocais_private.report_period(p_period,p_anchor,null,null,h.timezone);
  if not found or report_window.ends_at>asof then return null; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('phase7k:'||p_hospital||':'||p_period||':'||report_window.first_day,0)) then return null; end if;
  select * into prior from ocais_private.report_summary_versions where hospital_id=p_hospital and report_summary_versions.period=p_period
    and starts_on=report_window.first_day and definition='report-7k-v1' order by revision desc limit 1;
    select ocais_private.report_operations(scope,report_window.first_day,report_window.last_day_exclusive,asof)
    ||jsonb_build_object('finance',ocais_private.report_finance(scope,report_window.starts_at,report_window.ends_at),
      'notifications',ocais_private.report_notifications(scope,report_window.starts_at,report_window.ends_at),
      'staffing',ocais_private.report_staffing(scope,report_window.first_day,report_window.last_day_exclusive,asof))
  into snap from (select jsonb_build_object('hospital',p_hospital) scope) authority;
  if prior.snapshot is not distinct from snap and prior.timezone=h.timezone then return prior.revision; end if;
  insert into ocais_private.report_summary_versions values(p_hospital,p_period,report_window.first_day,'report-7k-v1',
    coalesce(prior.revision,0)+1,asof,h.timezone,snap);
  return coalesce(prior.revision,0)+1;
end $$;

revoke all on function public.phase7k_export(text,text,jsonb),public.phase7k_summarize(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.phase7k_export(text,text,jsonb) to service_role;
-- Summary writes use the database scheduler connection, never a browser role.

create table ocais_private.maintenance_notices (
  id uuid primary key default gen_random_uuid(),
  request uuid not null,
  created_by uuid not null,
  hospital_id uuid references public.hospitals(id),
  portals text[] not null check(cardinality(portals)>0 and portals<@array['patient','hospital','admin','scan','display']),
  translations jsonb not null,
  starts_at timestamptz not null,
  expires_at timestamptz not null check(expires_at>starts_at),
  published_at timestamptz,
  withdrawn_at timestamptz,
  unique(created_by,request),
  check(hospital_id is null or portals<@array['hospital'])
);
create table ocais_private.maintenance_notice_events (
  notice_id uuid not null references ocais_private.maintenance_notices(id),
  action text not null check(action in ('draft','publish','withdraw')),
  actor uuid not null,
  occurred_at timestamptz not null default clock_timestamp(),
  primary key(notice_id,action)
);
alter table ocais_private.maintenance_notices enable row level security;
alter table ocais_private.maintenance_notice_events enable row level security;
revoke all on ocais_private.maintenance_notices,ocais_private.maintenance_notice_events from public,anon,authenticated,service_role;

create function public.phase7k_notices(p_actor text,p_portal text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare proof uuid[]; notice ocais_private.maintenance_notices; context jsonb; hospital uuid; target uuid;
  action text:=p_input->>'action'; locale text:=coalesce(p_input->>'language','en'); copy jsonb:=p_input->'translations';
  audience text[]; starts timestamptz; ends timestamptz; request_id uuid; lang text;
begin
  if action='active' then
    if p_portal not in ('patient','hospital','admin','scan','display') or locale not in ('en','hi','mr') then return null; end if;
    if p_portal='hospital' and p_actor is not null then
      context:=ocais_private.consultation_staff_context(p_actor);
      hospital:=(context->>'hospitalId')::uuid;
    end if;
    return coalesce((select jsonb_agg(to_jsonb(n) order by n."startsAt",n.id) from (
      select id,translations->>locale message,starts_at "startsAt",expires_at "expiresAt"
      from ocais_private.maintenance_notices where published_at is not null and withdrawn_at is null
        and starts_at<=statement_timestamp() and expires_at>statement_timestamp()
        and p_portal=any(portals) and (hospital_id is null or hospital_id=hospital)
      order by starts_at,id limit 20
    ) n),'[]'::jsonb);
  end if;
  if p_portal<>'admin' or action not in ('draft','publish','withdraw','preview','manage') then return null; end if;
  proof:=ocais_private.finance_actor(p_actor,'notice_publish',action not in ('preview','manage'));
  if proof is null then return null; end if;
  if action='manage' then
    return coalesce((select jsonb_agg(to_jsonb(n)) from (
      select id,hospital_id,portals,translations,starts_at,expires_at,published_at,withdrawn_at
      from ocais_private.maintenance_notices order by starts_at desc,id limit 50
    ) n),'[]'::jsonb);
  elsif action='draft' then
    if jsonb_typeof(copy) is distinct from 'object' or jsonb_typeof(p_input->'portals') is distinct from 'array' then return null; end if;
    foreach lang in array array['en','hi','mr'] loop
      if jsonb_typeof(copy->lang) is distinct from 'string' or length(btrim(copy->>lang)) not between 1 and 480 then return null; end if;
    end loop;
    copy:=jsonb_build_object('en',btrim(copy->>'en'),'hi',btrim(copy->>'hi'),'mr',btrim(copy->>'mr'));
    request_id:=(p_input->>'request')::uuid;
    target:=(p_input->>'hospital')::uuid;
    starts:=(p_input->>'startsAt')::timestamptz;
    ends:=(p_input->>'expiresAt')::timestamptz;
    select array_agg(distinct value order by value) into audience from jsonb_array_elements_text(p_input->'portals');
    if request_id is null or starts is null or ends is null or not isfinite(starts) or not isfinite(ends)
      or ends<=greatest(starts,statement_timestamp()) or audience is null then return null; end if;
    insert into ocais_private.maintenance_notices(request,created_by,hospital_id,portals,translations,starts_at,expires_at)
      values(request_id,proof[4],target,audience,copy,starts,ends) on conflict(created_by,request) do nothing;
    select * into notice from ocais_private.maintenance_notices where created_by=proof[4] and request=request_id;
    if notice.hospital_id is distinct from target or notice.portals<>audience or notice.translations<>copy
      or notice.starts_at<>starts or notice.expires_at<>ends then return null; end if;
  else
    select * into notice from ocais_private.maintenance_notices where id=(p_input->>'id')::uuid for update;
    if not found then return null; end if;
    if action='publish' then
      if notice.withdrawn_at is not null or notice.expires_at<=clock_timestamp() then return null; end if;
      update ocais_private.maintenance_notices set published_at=coalesce(published_at,clock_timestamp())
        where id=notice.id returning * into notice;
    elsif action='withdraw' then
      if notice.published_at is null then return null; end if;
      update ocais_private.maintenance_notices set withdrawn_at=coalesce(withdrawn_at,clock_timestamp())
        where id=notice.id returning * into notice;
    end if;
  end if;
  if action<>'preview' then
    insert into ocais_private.maintenance_notice_events(notice_id,action,actor) values(notice.id,action,proof[4]) on conflict do nothing;
  end if;
  return to_jsonb(notice)-'created_by'-'request';
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
  or check_violation or foreign_key_violation or not_null_violation then return null;
end $$;

revoke all on function public.phase7k_notices(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.phase7k_notices(text,text,jsonb) to service_role;

create table ocais_private.report_summary_dirty (
  hospital_id uuid not null,
  service_day date not null,
  touched_at timestamptz not null default clock_timestamp(),
  daily_done boolean not null default false,
  primary key(hospital_id,service_day)
);
create table ocais_private.report_summary_cursor (
  singleton boolean primary key check(singleton),
  last_hospital uuid
);
alter table ocais_private.report_summary_dirty enable row level security;
alter table ocais_private.report_summary_cursor enable row level security;
revoke all on ocais_private.report_summary_dirty,ocais_private.report_summary_cursor from public,anon,authenticated,service_role;

create function ocais_private.report_mark_summary_dirty()
returns trigger language plpgsql security definer set search_path='' as $$
declare hospital uuid; day_value date;
begin
  if tg_table_name='appointments' then hospital:=new.hospital_id; day_value:=new.slot_date;
  elsif tg_table_name='finance_journals' or tg_table_name='notification_events' then
    hospital:=new.hospital_id;
    if hospital is null then return new; end if;
    select ((to_jsonb(new)->>case when tg_table_name='finance_journals' then 'occurred_at' else 'created_at' end)::timestamptz
      at time zone h.timezone)::date into day_value from public.hospitals h where h.id=hospital;
  else
    select a.hospital_id,a.slot_date into hospital,day_value from public.appointments a where a.id=new.appointment_id;
  end if;
  if hospital is not null and day_value is not null then
    insert into ocais_private.report_summary_dirty(hospital_id,service_day) values(hospital,day_value)
      on conflict(hospital_id,service_day) do update set touched_at=excluded.touched_at,daily_done=false;
  end if;
  return new;
end $$;
revoke all on function ocais_private.report_mark_summary_dirty() from public,anon,authenticated,service_role;
create trigger report_summary_appointment after insert or update of state,deleted_at on public.appointments
  for each row execute function ocais_private.report_mark_summary_dirty();
create trigger report_summary_consultation after insert or update of finished_at on ocais_private.consultations
  for each row execute function ocais_private.report_mark_summary_dirty();
create trigger report_summary_arrival after insert on ocais_private.desk_arrivals
  for each row execute function ocais_private.report_mark_summary_dirty();
create trigger report_summary_return after insert on ocais_private.queue_returns
  for each row execute function ocais_private.report_mark_summary_dirty();
create trigger report_summary_finance after insert on ocais_private.finance_journals
  for each row execute function ocais_private.report_mark_summary_dirty();
create trigger report_summary_notification after insert on ocais_private.notification_events
  for each row execute function ocais_private.report_mark_summary_dirty();

create function ocais_private.report_refresh_summaries()
returns void language plpgsql set search_path='' as $$
declare row record; cursor_id uuid; latest uuid; now_at timestamptz:=statement_timestamp(); day_value date;
  daily integer; monthly integer;
begin
  if not pg_try_advisory_xact_lock(395408,47) then return; end if;
  select last_hospital into cursor_id from ocais_private.report_summary_cursor where singleton;
  for row in select h.id,h.timezone from public.hospitals h where h.deleted_at is null
    and (cursor_id is null or h.id>cursor_id) and ocais_private.branch_live(h.id) order by h.id limit 15 loop
    day_value:=(now_at at time zone row.timezone)::date;
    perform public.phase7k_summarize(row.id,'daily',day_value-1);
    perform public.phase7k_summarize(row.id,'monthly',date_trunc('month',day_value::timestamp)::date-1);
    latest:=row.id;
  end loop;
  insert into ocais_private.report_summary_cursor values(true,latest)
  on conflict(singleton) do update set last_hospital=excluded.last_hospital;
  for row in select d.*, (now_at at time zone h.timezone)::date today
    from ocais_private.report_summary_dirty d join public.hospitals h on h.id=d.hospital_id
    where h.deleted_at is null and d.service_day<date_trunc('month',(now_at at time zone h.timezone))::date
    order by d.touched_at,d.hospital_id,d.service_day limit 25 for update of d skip locked loop
    daily:=public.phase7k_summarize(row.hospital_id,'daily',row.service_day);
    monthly:=public.phase7k_summarize(row.hospital_id,'monthly',row.service_day);
    if daily is not null and monthly is not null then
      delete from ocais_private.report_summary_dirty where hospital_id=row.hospital_id and service_day=row.service_day;
    end if;
  end loop;
  for row in select d.* from ocais_private.report_summary_dirty d join public.hospitals h on h.id=d.hospital_id
    where h.deleted_at is null and d.service_day<(now_at at time zone h.timezone)::date
      and not d.daily_done and d.service_day>=date_trunc('month',(now_at at time zone h.timezone))::date
    order by d.touched_at,d.hospital_id,d.service_day limit 25 for update of d skip locked loop
    daily:=public.phase7k_summarize(row.hospital_id,'daily',row.service_day);
    if daily is not null then
      update ocais_private.report_summary_dirty set daily_done=true where hospital_id=row.hospital_id and service_day=row.service_day;
    end if;
  end loop;
end $$;
revoke all on function ocais_private.report_refresh_summaries() from public,anon,authenticated,service_role;
