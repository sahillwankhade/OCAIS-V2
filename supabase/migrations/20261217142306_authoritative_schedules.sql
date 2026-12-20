-- Phase 7C.2. Effective-dated assignment schedules and persistent policy.
-- This migration owns configuration and eligibility inputs only. It does not
-- allocate patient slots or perform later booking/queue transitions.

create table ocais_private.staff_assignments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  membership_id uuid not null,
  grant_id uuid not null,
  role public.staff_role not null check (role in ('doctor','receptionist')),
  title text not null check (length(btrim(title)) between 1 and 120),
  active boolean not null default true,
  version integer not null default 1,
  created_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (id,hospital_id),
  foreign key (membership_id,hospital_id) references public.staff_memberships(id,hospital_id) on delete restrict,
  foreign key (grant_id,hospital_id) references public.staff_role_grants(id,hospital_id) on delete restrict,
  unique (grant_id)
);
create index staff_assignments_scope on ocais_private.staff_assignments(hospital_id,active,role);

create table ocais_private.staff_policy_versions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  assignment_id uuid,
  revision integer not null check (revision>0),
  max_visits integer not null default 30 check (max_visits between 1 and 500),
  booking_cutoff_minutes integer not null default 60 check (booking_cutoff_minutes between 0 and 1440),
  walkin_percent integer not null default 30 check (walkin_percent between 0 and 100),
  opening_lead_minutes integer not null default 120 check (opening_lead_minutes between 0 and 1440),
  consultation_duration_minutes integer not null default 5 check (consultation_duration_minutes between 1 and 240),
  call_grace_minutes integer not null default 5 check (call_grace_minutes between 2 and 15),
  checkin_minutes integer not null default 5 check (checkin_minutes between 1 and 30),
  created_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  superseded_at timestamptz,
  superseded_by text,
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id) on delete restrict
);
create unique index staff_policy_current
  on ocais_private.staff_policy_versions(hospital_id,assignment_id) nulls not distinct
  where superseded_at is null;
create unique index staff_policy_revision
  on ocais_private.staff_policy_versions(hospital_id,assignment_id,revision) nulls not distinct;

create table ocais_private.staff_schedule_periods (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  assignment_id uuid not null,
  weekdays smallint[] not null check (
    cardinality(weekdays) between 1 and 7
    and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]
  ),
  starts_at time not null,
  ends_at time not null,
  effective_from date not null,
  effective_to date,
  cabin_reference text,
  breaks jsonb not null default '[]'::jsonb check (
    jsonb_typeof(breaks)='array' and octet_length(breaks::text)<=10000
  ),
  active boolean not null default true,
  version integer not null default 1,
  created_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  ended_by text,
  check (ends_at>starts_at),
  check (effective_to is null or effective_to>=effective_from),
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id) on delete restrict
);
create index staff_schedule_periods_assignment
  on ocais_private.staff_schedule_periods(hospital_id,assignment_id,effective_from,effective_to)
  where active;

create table ocais_private.staff_schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  assignment_id uuid,
  exception_date date not null,
  closed boolean not null default true,
  starts_at time,
  ends_at time,
  reason text not null check (length(btrim(reason)) between 1 and 200),
  active boolean not null default true,
  version integer not null default 1,
  created_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  check (closed or (starts_at is not null and ends_at is not null and ends_at>starts_at)),
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id) on delete restrict
);
create unique index staff_schedule_exception_current
  on ocais_private.staff_schedule_exceptions(hospital_id,assignment_id,exception_date)
  nulls not distinct where active;

create table ocais_private.staff_restrictions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  assignment_id uuid,
  kind text not null check (kind in ('booking_stop','break')),
  reason text not null check (length(btrim(reason)) between 1 and 250),
  starts_at timestamptz not null default clock_timestamp(),
  ends_at timestamptz,
  active boolean not null default true,
  version integer not null default 1,
  created_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  ended_by text,
  check (ends_at is null or ends_at>starts_at),
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id) on delete restrict
);
create index staff_restrictions_active
  on ocais_private.staff_restrictions(hospital_id,assignment_id,kind) where active;

do $$
declare t text;
begin
  foreach t in array array['staff_assignments','staff_policy_versions','staff_schedule_periods',
    'staff_schedule_exceptions','staff_restrictions'] loop
    execute format('alter table ocais_private.%I enable row level security',t);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',t);
    execute format('create policy phase7c_private_deny on ocais_private.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
  end loop;
end $$;

create function ocais_private.phase7c_schedule_conflict(
  p_assignment uuid,
  p_weekdays smallint[],
  p_starts time,
  p_ends time,
  p_from date,
  p_to date
) returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  current_assignment ocais_private.staff_assignments;
  candidate_start timestamptz;
  candidate_end timestamptz;
  other_start timestamptz;
  other_end timestamptz;
  day_value date;
  last_day date;
  other record;
begin
  select * into current_assignment from ocais_private.staff_assignments where id=p_assignment;
  if not found then return true; end if;
  last_day:=least(coalesce(p_to,'infinity'::date),greatest(current_date,p_from)+370);
  if last_day<greatest(current_date,p_from) then return false; end if;
  for day_value in select generate_series(greatest(current_date,p_from),last_day,'1 day')::date loop
    if extract(isodow from day_value)::smallint=any(p_weekdays) then
      select (day_value+ p_starts) at time zone h.timezone,
        (day_value+p_ends) at time zone h.timezone
      into candidate_start,candidate_end
      from public.hospitals h where h.id=current_assignment.hospital_id;
      for other in
        select p.*,oh.timezone,oh.id as other_hospital
        from ocais_private.staff_schedule_periods p
        join ocais_private.staff_assignments a on a.id=p.assignment_id and a.hospital_id=p.hospital_id
        join public.staff_memberships m on m.id=a.membership_id
        join public.staff_memberships cm on cm.id=current_assignment.membership_id
        join public.hospitals oh on oh.id=p.hospital_id
        where p.active and a.active and m.staff_id=cm.staff_id
          and p.effective_from<=day_value
          and (p.effective_to is null or p.effective_to>=day_value)
          and extract(isodow from day_value)::smallint=any(p.weekdays)
          and (p.assignment_id=current_assignment.id or p.hospital_id<>current_assignment.hospital_id)
      loop
        other_start:=(day_value+other.starts_at) at time zone other.timezone;
        other_end:=(day_value+other.ends_at) at time zone other.timezone;
        if candidate_start<other_end and other_start<candidate_end then return true; end if;
      end loop;
    end if;
  end loop;
  return false;
end $$;
revoke all on function ocais_private.phase7c_schedule_conflict(uuid,smallint[],time,time,date,date)
  from public,anon,authenticated,service_role;

create function public.phase7c_schedule_command(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare
  ctx jsonb;
  actor_key text;
  op text:=p_input->>'action';
  req uuid:=nullif(p_input->>'request','')::uuid;
  digest bytea;
  prior_cmd ocais_private.staff_commands;
  hospital uuid;
  assignment ocais_private.staff_assignments;
  grant_row public.staff_role_grants;
  membership public.staff_memberships;
  policy ocais_private.staff_policy_versions;
  period ocais_private.staff_schedule_periods;
  exception_row ocais_private.staff_schedule_exceptions;
  restriction ocais_private.staff_restrictions;
  result jsonb;
  weekdays smallint[];
  version_value integer;
  revision_value integer;
  start_time time;
  end_time time;
  day_value date;
  break_item jsonb;
  break_start time;
  break_end time;
begin
  if p_actor is null or op is null or jsonb_typeof(p_input)<>'object' then return null; end if;
  ctx:=ocais_private.phase7c_context(p_actor,true);
  if ctx is null or ctx->>'kind'<>'staff' then return null; end if;
  actor_key:=ctx->>'key';
  hospital:=(ctx->>'hospitalId')::uuid;
  if req is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor_key||':'||req::text,7488));
  digest:=extensions.digest(p_input::text,'sha256');
  select * into prior_cmd from ocais_private.staff_commands
  where staff_commands.actor_key=actor_key and staff_commands.request_id=req;
  if found then
    if prior_cmd.fingerprint=digest then return prior_cmd.result; end if;
    return null;
  end if;

  if op='assignment_create' then
    if ctx->>'role'<>'admin' then return null; end if;
    select * into grant_row from public.staff_role_grants
    where id=(p_input->>'grantId')::uuid and hospital_id=hospital and revoked_at is null
      and role in ('doctor','receptionist') for share;
    select * into membership from public.staff_memberships
    where id=grant_row.membership_id and hospital_id=hospital and revoked_at is null;
    if grant_row.id is null or membership.id is null
      or nullif(btrim(p_input->>'title'),'') is null then return null; end if;
    insert into ocais_private.staff_assignments(
      hospital_id,membership_id,grant_id,role,title,created_by
    ) values(hospital,membership.id,grant_row.id,grant_row.role,btrim(p_input->>'title'),actor_key)
    returning * into assignment;
    result:=jsonb_build_object('outcome','created','id',assignment.id,'version',assignment.version);
  elsif op='policy_set' then
    if ctx->>'role'<>'admin' then return null; end if;
    version_value:=nullif(p_input->>'version','')::integer;
    if version_value is null or version_value<0 then return null; end if;
    if nullif(p_input->>'assignmentId','') is not null then
      select * into assignment from ocais_private.staff_assignments
      where id=(p_input->>'assignmentId')::uuid and hospital_id=hospital and active for update;
      if not found then return null; end if;
    end if;
    perform pg_advisory_xact_lock(hashtextextended(
      hospital::text||':policy:'||coalesce(assignment.id::text,'default'),7490
    ));
    select coalesce(max(revision),0) into revision_value
    from ocais_private.staff_policy_versions
    where hospital_id=hospital and assignment_id is not distinct from assignment.id;
    if revision_value<>version_value then return null; end if;
    update ocais_private.staff_policy_versions
    set superseded_at=clock_timestamp(),superseded_by=actor_key
    where hospital_id=hospital and assignment_id is not distinct from assignment.id
      and superseded_at is null;
    insert into ocais_private.staff_policy_versions(
      hospital_id,assignment_id,revision,max_visits,booking_cutoff_minutes,walkin_percent,
      opening_lead_minutes,consultation_duration_minutes,call_grace_minutes,checkin_minutes,created_by
    ) values(
      hospital,assignment.id,revision_value+1,coalesce((p_input->>'maxVisits')::integer,30),
      coalesce((p_input->>'cutoffMinutes')::integer,60),coalesce((p_input->>'walkinPercent')::integer,30),
      coalesce((p_input->>'openingLeadMinutes')::integer,120),
      coalesce((p_input->>'durationMinutes')::integer,5),coalesce((p_input->>'callGraceMinutes')::integer,5),
      coalesce((p_input->>'checkinMinutes')::integer,5),actor_key
    ) returning * into policy;
    result:=jsonb_build_object('outcome','saved','id',policy.id,'revision',policy.revision);
  elsif op='period_add' then
    select * into assignment from ocais_private.staff_assignments
    where id=(p_input->>'assignmentId')::uuid and hospital_id=hospital and active for update;
    if not found then return null; end if;
    select m.* into membership from public.staff_memberships m where m.id=assignment.membership_id;
    if ctx->>'role'<>'admin'
      and (ctx->>'role'<>assignment.role::text or ctx->>'actorId'<>membership.staff_id::text) then return null; end if;
    select array_agg(distinct value::smallint) into weekdays
    from jsonb_array_elements_text(p_input->'weekdays');
    start_time:=nullif(p_input->>'startsAt','')::time;
    end_time:=nullif(p_input->>'endsAt','')::time;
    day_value:=nullif(p_input->>'effectiveFrom','')::date;
    if weekdays is null or cardinality(weekdays) not between 1 and 7
      or start_time is null or end_time is null or end_time<=start_time or day_value is null
      or (nullif(p_input->>'effectiveTo','') is not null
        and (p_input->>'effectiveTo')::date<day_value) then return null; end if;
    if jsonb_typeof(coalesce(p_input->'breaks','[]'::jsonb))<>'array' then return null; end if;
    for break_item in select value from jsonb_array_elements(coalesce(p_input->'breaks','[]'::jsonb)) loop
      break_start:=nullif(break_item->>'startsAt','')::time;
      break_end:=nullif(break_item->>'endsAt','')::time;
      if jsonb_typeof(break_item)<>'object' or break_start is null or break_end is null
        or break_start<start_time or break_end>end_time or break_end<=break_start
        then return null; end if;
    end loop;
    if ocais_private.phase7c_schedule_conflict(
      assignment.id,weekdays,start_time,end_time,day_value,nullif(p_input->>'effectiveTo','')::date
    ) then return null; end if;
    insert into ocais_private.staff_schedule_periods(
      hospital_id,assignment_id,weekdays,starts_at,ends_at,effective_from,effective_to,
      cabin_reference,breaks,created_by
    ) values(
      hospital,assignment.id,weekdays,start_time,end_time,day_value,nullif(p_input->>'effectiveTo','')::date,
      nullif(btrim(p_input->>'cabinReference'),''),coalesce(p_input->'breaks','[]'::jsonb),actor_key
    ) returning * into period;
    result:=jsonb_build_object('outcome','created','id',period.id,'version',period.version);
  elsif op='exception_set' then
    if ctx->>'role'<>'admin' then return null; end if;
    if nullif(p_input->>'assignmentId','') is not null then
      select * into assignment from ocais_private.staff_assignments
      where id=(p_input->>'assignmentId')::uuid and hospital_id=hospital and active;
      if not found then return null; end if;
    end if;
    day_value:=nullif(p_input->>'date','')::date;
    if day_value is null or nullif(btrim(p_input->>'reason'),'') is null
      or (p_input->'closed' is distinct from 'true'::jsonb
        and (nullif(p_input->>'startsAt','') is null or nullif(p_input->>'endsAt','') is null
          or (p_input->>'endsAt')::time<=(p_input->>'startsAt')::time)) then return null; end if;
    update ocais_private.staff_schedule_exceptions
    set active=false,version=version+1
    where hospital_id=hospital and assignment_id is not distinct from assignment.id
      and exception_date=day_value and active;
    insert into ocais_private.staff_schedule_exceptions(
      hospital_id,assignment_id,exception_date,closed,starts_at,ends_at,reason,created_by
    ) values(
      hospital,assignment.id,day_value,p_input->'closed' is not distinct from 'true'::jsonb,
      nullif(p_input->>'startsAt','')::time,nullif(p_input->>'endsAt','')::time,btrim(p_input->>'reason'),actor_key
    ) returning * into exception_row;
    result:=jsonb_build_object('outcome','saved','id',exception_row.id,'version',exception_row.version);
  elsif op in ('restriction_set','restriction_end') then
    if op='restriction_set' then
      if nullif(p_input->>'assignmentId','') is not null then
        select * into assignment from ocais_private.staff_assignments
        where id=(p_input->>'assignmentId')::uuid and hospital_id=hospital and active;
        if not found then return null; end if;
        select * into membership from public.staff_memberships where id=assignment.membership_id;
        if ctx->>'role'<>'admin'
          and (ctx->>'role'<>assignment.role::text or ctx->>'actorId'<>membership.staff_id::text) then return null; end if;
      elsif ctx->>'role'<>'admin' then return null;
      end if;
      if p_input->>'kind' not in ('booking_stop','break')
        or nullif(btrim(p_input->>'reason'),'') is null then return null; end if;
      insert into ocais_private.staff_restrictions(
        hospital_id,assignment_id,kind,reason,starts_at,ends_at,created_by
      ) values(
        hospital,assignment.id,p_input->>'kind',btrim(p_input->>'reason'),
        coalesce(nullif(p_input->>'startsAt','')::timestamptz,clock_timestamp()),
        nullif(p_input->>'endsAt','')::timestamptz,actor_key
      ) returning * into restriction;
      result:=jsonb_build_object('outcome','created','id',restriction.id,'version',restriction.version);
    else
      select * into restriction from ocais_private.staff_restrictions
      where id=(p_input->>'id')::uuid and hospital_id=hospital and active for update;
      if not found or restriction.version<>nullif(p_input->>'version','')::integer then return null; end if;
      if ctx->>'role'<>'admin' then
        select * into assignment from ocais_private.staff_assignments where id=restriction.assignment_id;
        select * into membership from public.staff_memberships where id=assignment.membership_id;
        if restriction.assignment_id is null or ctx->>'actorId'<>membership.staff_id::text then return null; end if;
      end if;
      update ocais_private.staff_restrictions
      set active=false,version=version+1,ended_at=clock_timestamp(),ended_by=actor_key
      where id=restriction.id returning * into restriction;
      result:=jsonb_build_object('outcome','ended','id',restriction.id,'version',restriction.version);
    end if;
  else
    return null;
  end if;
  if result is null then return null; end if;
  perform ocais_private.phase7c_emit(hospital,actor_key,req,'ScheduleChanged',result);
  insert into ocais_private.staff_commands(actor_key,request_id,fingerprint,result)
  values(actor_key,req,digest,result);
  return result;
end $$;
revoke all on function public.phase7c_schedule_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.phase7c_schedule_command(text,jsonb) to service_role;
