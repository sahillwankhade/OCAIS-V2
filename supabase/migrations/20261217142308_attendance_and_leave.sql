-- Phase 7C.3. Branch-specific leave and verified physical attendance.
-- Authentication creates no attendance evidence. Corrections append history.

create table ocais_private.staff_leave_requests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  membership_id uuid not null,
  staff_id uuid not null references public.staff_identities(staff_id) on delete restrict,
  assignment_id uuid,
  starts_on date not null,
  ends_on date not null,
  reason text not null check (length(btrim(reason)) between 1 and 300),
  state text not null default 'pending' check (state in ('pending','approved','rejected','cancelled')),
  maker_text text not null,
  checker_text text,
  decision_reason text,
  version integer not null default 1,
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  check (ends_on>=starts_on),
  foreign key (membership_id,hospital_id) references public.staff_memberships(id,hospital_id) on delete restrict,
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id) on delete restrict
);
create index staff_leave_scope
  on ocais_private.staff_leave_requests(hospital_id,staff_id,starts_on,ends_on);
create index staff_leave_pending
  on ocais_private.staff_leave_requests(hospital_id,state,starts_on);

create table ocais_private.staff_attendance_records (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  membership_id uuid not null,
  staff_id uuid not null references public.staff_identities(staff_id) on delete restrict,
  assignment_id uuid,
  work_date date not null,
  status text not null check (status in ('present','absent')),
  source text not null check (source in ('physical_scan','station_verification','in_person_review')),
  evidence_hash text not null check (evidence_hash ~ '^[a-f0-9]{64}$'),
  verifier_text text not null,
  verified_by_staff_id uuid references public.staff_accounts(id) on delete restrict,
  verified_at timestamptz not null default clock_timestamp(),
  correction_of uuid references ocais_private.staff_attendance_records(id) on delete restrict,
  correction_reason text,
  reviewer_text text,
  superseded_at timestamptz,
  superseded_by text,
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  check (verifier_text like 'platform:%' or verified_by_staff_id is not null),
  check (correction_of is null or nullif(btrim(correction_reason),'') is not null),
  foreign key (membership_id,hospital_id) references public.staff_memberships(id,hospital_id) on delete restrict,
  foreign key (assignment_id,hospital_id) references ocais_private.staff_assignments(id,hospital_id) on delete restrict
);
create unique index staff_attendance_current
  on ocais_private.staff_attendance_records(hospital_id,staff_id,work_date)
  where superseded_at is null;
create index staff_attendance_history
  on ocais_private.staff_attendance_records(hospital_id,staff_id,work_date,created_at desc);

alter table ocais_private.staff_leave_requests enable row level security;
alter table ocais_private.staff_attendance_records enable row level security;
revoke all on ocais_private.staff_leave_requests,ocais_private.staff_attendance_records
  from public,anon,authenticated,service_role;
create policy phase7c_private_deny on ocais_private.staff_leave_requests
  as restrictive for all to anon,authenticated using(false) with check(false);
create policy phase7c_private_deny on ocais_private.staff_attendance_records
  as restrictive for all to anon,authenticated using(false) with check(false);

create function public.phase7c_attendance_command(p_actor text,p_input jsonb)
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
  membership public.staff_memberships;
  assignment ocais_private.staff_assignments;
  leave_row ocais_private.staff_leave_requests;
  attendance ocais_private.staff_attendance_records;
  result jsonb;
  local_day date;
  target_staff uuid;
  version_value integer;
begin
  if p_actor is null or op is null or jsonb_typeof(p_input)<>'object' then return null; end if;
  ctx:=ocais_private.phase7c_context(p_actor,true);
  if ctx is null then return null; end if;
  actor_key:=ctx->>'key';
  hospital:=nullif(ctx->>'hospitalId','')::uuid;
  if req is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor_key||':'||req::text,7489));
  digest:=extensions.digest(p_input::text,'sha256');
  select * into prior_cmd from ocais_private.staff_commands
  where staff_commands.actor_key=actor_key and staff_commands.request_id=req;
  if found then
    if prior_cmd.fingerprint=digest then return prior_cmd.result; end if;
    return null;
  end if;

  if op='leave_request' then
    if ctx->>'kind'<>'staff' then return null; end if;
    target_staff:=(ctx->>'actorId')::uuid;
    select * into membership from public.staff_memberships
    where hospital_id=hospital and staff_id=target_staff and revoked_at is null for update;
    local_day:=(clock_timestamp() at time zone (select timezone from public.hospitals where id=hospital))::date;
    if membership.id is null or nullif(btrim(p_input->>'reason'),'') is null
      or nullif(p_input->>'startsOn','') is null or nullif(p_input->>'endsOn','') is null
      or (p_input->>'startsOn')::date<local_day
      or (p_input->>'endsOn')::date<(p_input->>'startsOn')::date then return null; end if;
    if nullif(p_input->>'assignmentId','') is not null then
      select * into assignment from ocais_private.staff_assignments
      where id=(p_input->>'assignmentId')::uuid and membership_id=membership.id and hospital_id=hospital and active;
      if not found then return null; end if;
    end if;
    if exists(select from ocais_private.staff_leave_requests l
      where l.hospital_id=hospital and l.staff_id=target_staff and l.state in ('pending','approved')
        and daterange(l.starts_on,l.ends_on,'[]') && daterange((p_input->>'startsOn')::date,(p_input->>'endsOn')::date,'[]'))
      then return null; end if;
    insert into ocais_private.staff_leave_requests(
      hospital_id,membership_id,staff_id,assignment_id,starts_on,ends_on,reason,maker_text,request_id
    ) values(
      hospital,membership.id,target_staff,assignment.id,(p_input->>'startsOn')::date,
      (p_input->>'endsOn')::date,btrim(p_input->>'reason'),actor_key,req
    ) returning * into leave_row;
    result:=jsonb_build_object('outcome','pending','id',leave_row.id,'version',leave_row.version);
  elsif op='leave_decide' then
    select * into leave_row from ocais_private.staff_leave_requests
    where id=(p_input->>'id')::uuid and state='pending' for update;
    if leave_row.id is null or leave_row.version<>nullif(p_input->>'version','')::integer
      or p_input->>'decision' not in ('approve','reject')
      or nullif(btrim(p_input->>'reason'),'') is null then return null; end if;
    if ctx->>'kind'='staff' then
      if ctx->>'role'<>'admin' or ctx->>'hospitalId'<>leave_row.hospital_id::text
        or (ctx->>'actorId')::uuid=leave_row.staff_id
        or actor_key=leave_row.maker_text then return null; end if;
    elsif ctx->>'kind'<>'platform' then return null;
    end if;
    update ocais_private.staff_leave_requests
    set state=case when p_input->>'decision'='approve' then 'approved' else 'rejected' end,
      checker_text=actor_key,decision_reason=btrim(p_input->>'reason'),
      version=version+1,decided_at=clock_timestamp()
    where id=leave_row.id returning * into leave_row;
    result:=jsonb_build_object('outcome',leave_row.state,'id',leave_row.id,'version',leave_row.version);
  elsif op in ('attendance_verify','absence_record') then
    if ctx->>'kind'<>'staff' or ctx->>'role' not in ('admin','receptionist')
      or nullif(p_input->>'staffId','') is null
      or (p_input->>'evidence') !~ '^[a-f0-9]{64}$'
      or p_input->>'source' not in ('physical_scan','station_verification','in_person_review') then return null; end if;
    target_staff:=(p_input->>'staffId')::uuid;
    if target_staff=(ctx->>'actorId')::uuid then return null; end if;
    select * into membership from public.staff_memberships
    where hospital_id=hospital and staff_id=target_staff and revoked_at is null for update;
    local_day:=(clock_timestamp() at time zone (select timezone from public.hospitals where id=hospital))::date;
    if membership.id is null or nullif(p_input->>'workDate','') is null
      or (p_input->>'workDate')::date>local_day then return null; end if;
    if nullif(p_input->>'assignmentId','') is not null then
      select * into assignment from ocais_private.staff_assignments
      where id=(p_input->>'assignmentId')::uuid and membership_id=membership.id and hospital_id=hospital and active;
      if not found then return null; end if;
    end if;
    insert into ocais_private.staff_attendance_records(
      hospital_id,membership_id,staff_id,assignment_id,work_date,status,source,evidence_hash,
      verifier_text,verified_by_staff_id,request_id
    ) values(
      hospital,membership.id,target_staff,assignment.id,(p_input->>'workDate')::date,
      case when op='absence_record' then 'absent' else 'present' end,p_input->>'source',
      p_input->>'evidence',actor_key,(ctx->>'actorId')::uuid,req
    ) returning * into attendance;
    result:=jsonb_build_object('outcome',attendance.status,'id',attendance.id,'workDate',attendance.work_date);
  elsif op='attendance_correct' then
    select * into attendance from ocais_private.staff_attendance_records
    where id=(p_input->>'id')::uuid and superseded_at is null for update;
    if attendance.id is null or p_input->>'status' not in ('present','absent')
      or (p_input->>'evidence') !~ '^[a-f0-9]{64}$'
      or nullif(btrim(p_input->>'reason'),'') is null then return null; end if;
    if ctx->>'kind'='staff' then
      if ctx->>'role'<>'admin' or ctx->>'hospitalId'<>attendance.hospital_id::text
        or (ctx->>'actorId')::uuid=attendance.staff_id
        or actor_key=attendance.verifier_text then return null; end if;
    elsif ctx->>'kind'<>'platform' then return null;
    end if;
    update ocais_private.staff_attendance_records
    set superseded_at=clock_timestamp(),superseded_by=actor_key
    where id=attendance.id;
    insert into ocais_private.staff_attendance_records(
      hospital_id,membership_id,staff_id,assignment_id,work_date,status,source,evidence_hash,
      verifier_text,verified_by_staff_id,correction_of,correction_reason,reviewer_text,request_id
    ) values(
      attendance.hospital_id,attendance.membership_id,attendance.staff_id,attendance.assignment_id,
      attendance.work_date,p_input->>'status','in_person_review',p_input->>'evidence',
      actor_key,nullif(ctx->>'actorId','')::uuid,attendance.id,btrim(p_input->>'reason'),actor_key,req
    ) returning * into attendance;
    result:=jsonb_build_object('outcome','corrected','id',attendance.id,'correctionOf',attendance.correction_of);
  else
    return null;
  end if;
  if result is null then return null; end if;
  perform ocais_private.phase7c_emit(
    coalesce(hospital,attendance.hospital_id,leave_row.hospital_id),actor_key,req,'AttendanceOrLeave',result
  );
  insert into ocais_private.staff_commands(actor_key,request_id,fingerprint,result)
  values(actor_key,req,digest,result);
  return result;
end $$;
revoke all on function public.phase7c_attendance_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.phase7c_attendance_command(text,jsonb) to service_role;
