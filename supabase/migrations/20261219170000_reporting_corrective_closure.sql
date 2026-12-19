-- Phase 7K.1: independently authorized tenant notices and expiring private snapshots.
alter table ocais_private.maintenance_notices drop constraint maintenance_notices_check1;
alter table ocais_private.report_exports drop constraint report_exports_status_check;
alter table ocais_private.report_exports add constraint report_exports_status_check check(status in ('requested','ready','expired'));

create function ocais_private.report_expire_exports(p_now timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if p_now is null or p_now>clock_timestamp() then return null; end if;
  update ocais_private.report_exports j set status='expired',snapshot='{}'::jsonb
    where j.status<>'expired' and (j.expires_at<=p_now or exists(select from ocais_private.reporting_policy p
      where p.export_lifetime is not null and j.created_at+p.export_lifetime<=p_now));
  get diagnostics changed=row_count;
  return changed;
end $$;
revoke all on function ocais_private.report_expire_exports(timestamptz) from public,anon,authenticated,service_role;

create or replace function public.phase7k_notices(p_actor text,p_portal text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare proof uuid[]; notice ocais_private.maintenance_notices; context jsonb; hospital uuid; target uuid; patient uuid; lease ocais_private.station_leases; platform_scope boolean:=false;
  action text:=p_input->>'action'; locale text:=coalesce(p_input->>'language','en'); copy jsonb:=p_input->'translations';
  audience text[]; starts timestamptz; ends timestamptz; request_id uuid; lang text;
begin
  if action='active' then
    if p_portal not in ('patient','hospital','admin','scan','display') or locale not in ('en','hi','mr') then return null; end if;
    if p_portal='hospital' and p_actor is not null then
      context:=ocais_private.consultation_staff_context(p_actor);
      hospital:=(context->>'hospitalId')::uuid;
    end if;
    if p_portal='patient' then
      patient:=ocais_private.phase7d_patient_owner(p_actor,false);
    elsif p_portal in ('scan','display') and p_input ? 'device' and p_input ? 'credential' then
      lease:=ocais_private.authorize_station((p_input->>'device')::uuid,p_input->>'credential',upper(p_portal)::public.device_type);
      hospital:=lease.hospital_id;
    elsif p_portal='admin' then
      if ocais_private.finance_actor(p_actor,'report_read',false) is not null
        or ocais_private.finance_actor(p_actor,'notice_publish',false) is not null then
        platform_scope:=true;
      end if;
    end if;
    return coalesce((select jsonb_agg(to_jsonb(n) order by n."startsAt",n.id) from (
      select id,translations->>locale message,starts_at "startsAt",expires_at "expiresAt"
      from ocais_private.maintenance_notices where published_at is not null and withdrawn_at is null
        and starts_at<=statement_timestamp() and expires_at>statement_timestamp()
        and p_portal=any(portals) and (hospital_id is null or hospital_id=hospital or platform_scope
          or (patient is not null and exists(select from public.appointments a join public.hospitals h on h.id=a.hospital_id
            where a.patient_id=patient and a.family_member_id is null and a.hospital_id=maintenance_notices.hospital_id
              and a.deleted_at is null and a.state in ('BOOKED','CHECKED_IN','IN_CONSULT')
              and a.slot_date>=(statement_timestamp() at time zone h.timezone)::date)))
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

create or replace function public.phase7k_export(p_actor text,p_portal text,p_input jsonb)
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
    or job.status='expired' or job.minimum_cohort<>policy.minimum_cohort or job.environment<>policy.environment
    or job.created_at+policy.export_lifetime<=clock_timestamp() then return null; end if;
  if action in ('generate','download') and (p_input ? 'format' and p_input->>'format' is distinct from job.format
    or p_input ? 'language' and p_input->>'language' is distinct from job.language
    or p_input ? 'filters' and p_input->'filters' is distinct from job.filters) then return null; end if;
  scope:=ocais_private.report_scope(p_actor,p_portal,job.filters);
  if scope is null or scope is distinct from job.scope then return null; end if;
  if scope->>'kind'='operations' and scope->>'role' in ('admin','platform')
    and not policy.overlapping_filters_approved then return null; end if;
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

create or replace function ocais_private.report_refresh_summaries()
returns void language plpgsql set search_path='' as $$
declare row record; cursor_id uuid; latest uuid; now_at timestamptz:=statement_timestamp(); day_value date;
  daily integer; monthly integer;
begin
  if not pg_try_advisory_xact_lock(395408,47) then return; end if;
  perform ocais_private.report_expire_exports(now_at);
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
alter table ocais_private.reporting_policy add column overlapping_filters_approved boolean not null default false;

create or replace function ocais_private.report_scope(p_actor text,p_portal text,p_input jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare context jsonb; proof uuid[]; hospital uuid; doctor uuid; department uuid;
  kind text:=coalesce(p_input->>'kind','operations');
begin
  if jsonb_typeof(p_input) is distinct from 'object' or exists(
    select from jsonb_each(p_input) entry where entry.key not in ('action','kind','period','anchor','start','end','hospital','doctor','department')
      or jsonb_typeof(entry.value) is distinct from 'string') then return null; end if;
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
      if p_input ? 'department' then return null; end if;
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

create or replace function public.phase7k_report(p_actor text,p_portal text,p_input jsonb)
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
      if scope->>'role' in ('admin','platform') and not exists(select from ocais_private.reporting_policy p
        where p.minimum_cohort is not null and p.overlapping_filters_approved) then
        facts:=jsonb_build_object('totals',null,'durationMinutes',null,'rush',null,'prediction',null,'suppression','policy_required');
      end if;
      if scope->>'role'<>'receptionist' and scope->>'hospital' is not null
        and (scope->>'role'='doctor' or exists(select from ocais_private.reporting_policy p where p.minimum_cohort is not null and p.overlapping_filters_approved)) then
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
create table ocais_private.report_queue_events (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments(id),
  kind text not null check(kind in ('missed','recall')),
  occurred_at timestamptz not null default clock_timestamp()
);
alter table ocais_private.report_queue_events enable row level security;
revoke all on ocais_private.report_queue_events from public,anon,authenticated,service_role;
create index report_queue_events_visit on ocais_private.report_queue_events(appointment_id,kind,occurred_at);
create function ocais_private.report_queue_event()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.missed and not coalesce(old.missed,false) then
    insert into ocais_private.report_queue_events(appointment_id,kind) values(new.appointment_id,'missed');
  elsif old.missed and not new.missed and new.return_order is distinct from old.return_order then
    insert into ocais_private.report_queue_events(appointment_id,kind) values(new.appointment_id,'recall');
  end if;
  return new;
end $$;
revoke all on function ocais_private.report_queue_event() from public,anon,authenticated,service_role;
create trigger report_queue_event after insert or update on ocais_private.queue_marks
  for each row execute function ocais_private.report_queue_event();
create trigger report_summary_queue_event after insert on ocais_private.report_queue_events
  for each row execute function ocais_private.report_mark_summary_dirty();

create or replace function ocais_private.report_operations(scope jsonb,p_first date,p_end date,p_asof timestamptz)
returns jsonb language sql stable set search_path='' as $$
with limits as (
  select (scope->>'hospital')::uuid hospital,(scope->>'doctor')::uuid doctor,(scope->>'department')::uuid department,
    (scope->>'actor')::uuid actor,coalesce(scope->>'role'='receptionist',false) receptionist
), visits as materialized (
  select a.id,a.state,a.is_walk_in,a.created_at booked,v.arrived_at,c.started_at,c.finished_at,
    h.timezone,r.amount_paise,r.disruption_at,
    exists(select from ocais_private.payment_intents i join ocais_private.payment_fulfilments f on f.intent_id=i.id
      where i.upgrade_visit_id=a.id and f.committed_at<=p_asof) upgraded,
    coalesce(m.missed,false) or exists(select from ocais_private.notification_events n where n.appointment_id=a.id and n.category='missed' and n.created_at<=p_asof)
      or exists(select from ocais_private.report_queue_events e where e.appointment_id=a.id and e.kind='missed' and e.occurred_at<=p_asof) missed,
    (select count(*) from ocais_private.queue_returns q where q.appointment_id=a.id and q.accepted_at<=p_asof) returns,
    (select count(*) from ocais_private.report_queue_events e where e.appointment_id=a.id and e.kind='recall' and e.occurred_at<=p_asof) recalls,
    (select count(*) from ocais_private.report_queue_events e where e.appointment_id=a.id and e.kind='missed' and e.occurred_at<=p_asof) missed_events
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
    'returnEvents',coalesce(sum(returns),0),'recalledVisits',count(*) filter(where recalls>0),'recallEvents',coalesce(sum(recalls),0),'missedEvents',coalesce(sum(missed_events),0),'walkIn',count(*) filter(where is_walk_in),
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
    when scope->>'role'='doctor' or scope->>'role' is null then t.value
    when c.n=0 or (c.n>=c.floor and not exists(select from jsonb_each_text(t.value) cell
      where cell.value::numeric between 1 and c.floor-1)) then t.value end,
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

-- Late matching moves the original capture into the hospital's historical period.
create function ocais_private.report_mark_late_capture()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into ocais_private.report_summary_dirty(hospital_id,service_day)
  select i.hospital_id,(u.received_at at time zone h.timezone)::date
  from ocais_private.payment_unmatched u
  join ocais_private.payment_captures c on c.id=new.capture_id
  join ocais_private.payment_attempts a on a.id=c.attempt_id
  join ocais_private.payment_intents i on i.id=a.intent_id
  join public.hospitals h on h.id=i.hospital_id
  where u.id=new.unmatched_id
  on conflict(hospital_id,service_day) do update set touched_at=excluded.touched_at,daily_done=false;
  return new;
end $$;
revoke all on function ocais_private.report_mark_late_capture() from public,anon,authenticated,service_role;
create trigger report_summary_late_capture after insert on ocais_private.unmatched_payment_resolutions
  for each row execute function ocais_private.report_mark_late_capture();

-- Callback evidence can arrive after the event's reporting day.
create function ocais_private.report_mark_late_delivery()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into ocais_private.report_summary_dirty(hospital_id,service_day)
  select e.hospital_id,(e.created_at at time zone h.timezone)::date
  from ocais_private.notification_attempts a join ocais_private.notification_jobs j on j.id=a.job_id
  join ocais_private.notification_events e on e.id=j.event_id join public.hospitals h on h.id=e.hospital_id
  where a.id=new.attempt_id
  on conflict(hospital_id,service_day) do update set touched_at=excluded.touched_at,daily_done=false;
  return new;
end $$;
revoke all on function ocais_private.report_mark_late_delivery() from public,anon,authenticated,service_role;
create trigger report_summary_late_delivery after insert on ocais_private.notification_delivery_evidence
  for each row execute function ocais_private.report_mark_late_delivery();
