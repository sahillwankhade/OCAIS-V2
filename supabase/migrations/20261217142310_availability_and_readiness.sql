-- Phase 7C.4. Shared eligibility contract and revision-bound hospital readiness.
-- Capacity reductions never rewrite commitments. Booking/queue transitions stay closed.

insert into ocais_private.staff_departments(hospital_id,name,created_by,updated_by)
select h.id,btrim(department),'migration:7c','migration:7c'
from public.hospitals h
cross join lateral jsonb_array_elements_text(
  coalesce((select to_jsonb(h.departments)),'[]'::jsonb)
) department
where nullif(btrim(department),'') is not null
on conflict do nothing;

insert into ocais_private.staff_profiles(staff_id,full_name,official_email,mobile,updated_by)
select bp.staff_id,bp.full_name,bp.email,null,'migration:7c'
from ocais_private.branch_people bp
join public.staff_identities si on si.staff_id=bp.staff_id
where bp.revoked_at is null and bp.staff_id is not null
on conflict(staff_id) do nothing;

insert into ocais_private.staff_employment_history(
  hospital_id,membership_id,department_id,designation,engagement_type,joining_date,
  version,effective_from,created_by
)
select m.hospital_id,m.id,
  (select d.id from ocais_private.staff_departments d where d.hospital_id=m.hospital_id and d.active order by d.created_at limit 1),
  coalesce((select r.profile->>'adminDesignation' from ocais_private.branch_revisions r
    where r.branch=m.hospital_id order by revision desc limit 1),a.role::text),
  case lower(coalesce((select r.profile->>'employment' from ocais_private.branch_revisions r
    where r.branch=m.hospital_id order by revision desc limit 1),'permanent'))
    when 'owner' then 'owner' when 'permanent' then 'permanent'
    when 'visiting' then 'visiting' when 'consultant' then 'consultant'
    when 'contract' then 'contract' when 'temporary' then 'temporary'
    else 'permanent' end,
  coalesce((select (r.profile->>'joining')::date from ocais_private.branch_revisions r
    where r.branch=m.hospital_id order by revision desc limit 1),current_date),
  1,m.created_at,'migration:7c'
from public.staff_memberships m
join public.staff_accounts a on a.id=m.staff_id
where not exists(select from ocais_private.staff_employment_history e where e.membership_id=m.id);

create function ocais_private.seed_setup_departments()
returns trigger language plpgsql security definer set search_path='' as $$
declare department text;
begin
  if new.departments is null
    or not exists(select from ocais_private.branch_cases b where b.id=new.id and b.stage='setup')
    then return new; end if;
  foreach department in array new.departments loop
    if nullif(btrim(department),'') is not null then
      insert into ocais_private.staff_departments(hospital_id,name,created_by,updated_by)
      values(new.id,btrim(department),'branch_setup','branch_setup')
      on conflict do nothing;
    end if;
  end loop;
  return new;
end $$;
revoke all on function ocais_private.seed_setup_departments()
  from public,anon,authenticated,service_role;
create trigger seed_setup_departments after update of departments on public.hospitals
  for each row when (old.departments is distinct from new.departments)
  execute function ocais_private.seed_setup_departments();

create table ocais_private.readiness_decisions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references ocais_private.branch_cases(id) on delete restrict,
  revision integer not null,
  eligible boolean not null,
  checks jsonb not null check (jsonb_typeof(checks)='object'),
  computed_at timestamptz not null default clock_timestamp(),
  valid_until timestamptz not null,
  trigger_source text not null
);
create index readiness_decisions_branch
  on ocais_private.readiness_decisions(branch_id,revision,computed_at desc);
alter table ocais_private.readiness_decisions enable row level security;
revoke all on ocais_private.readiness_decisions from public,anon,authenticated,service_role;
create policy phase7c_private_deny on ocais_private.readiness_decisions
  as restrictive for all to anon,authenticated using(false) with check(false);

create function ocais_private.readiness_check(p_branch uuid,p_revision integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  b ocais_private.branch_cases;
  admin_ok boolean;
  departments_ok boolean;
  doctor_ok boolean;
  reception_ok boolean;
  schedules_ok boolean;
  policy_ok boolean;
  doctor_assignment uuid;
  reception_grant uuid;
  schedule_evidence uuid;
  policy_evidence uuid;
  checks jsonb;
begin
  select * into b from ocais_private.branch_cases where id=p_branch;
  if not found or b.revision is distinct from p_revision then
    return jsonb_build_object('eligible',false,'revision',p_revision,
      'checks',jsonb_build_object('revision','Revision mismatch'));
  end if;
  select exists(
    select from public.staff_role_grants g
    join public.staff_memberships m on m.id=g.membership_id and m.hospital_id=g.hospital_id
    join public.staff_identities si on si.staff_id=m.staff_id
    join public.staff_accounts a on a.id=m.staff_id and a.hospital_id=g.hospital_id
    join public.auth_factors f on f.account_id=a.id and f.portal='hospital'
    join ocais_private.staff_profiles sp on sp.staff_id=a.id
    where g.hospital_id=p_branch and g.role='admin' and g.revoked_at is null
      and m.revoked_at is null and si.revoked_at is null
      and a.disabled_at is null and a.deleted_at is null
      and g.approval_audit_id is not null and m.approval_audit_id is not null
  ) into admin_ok;
  select exists(select from ocais_private.staff_departments d
    where d.hospital_id=p_branch and d.active) into departments_ok;
  select a.id into doctor_assignment
  from ocais_private.staff_assignments a
  join ocais_private.staff_professional_verifications v
    on v.doctor_id=(
      select g.doctor_id from public.staff_role_grants g where g.id=a.grant_id
    ) and v.hospital_id=a.hospital_id
  where a.hospital_id=p_branch and a.role='doctor' and a.active
    and v.state='verified'
    and v.version=(select max(v2.version) from ocais_private.staff_professional_verifications v2
      where v2.doctor_id=v.doctor_id and v2.hospital_id=v.hospital_id)
    and (nullif(v.professional->>'registrationExpiryDate','') is null
      or (v.professional->>'registrationExpiryDate')::date>=current_date)
  order by a.created_at limit 1;
  doctor_ok:=doctor_assignment is not null;
  select a.grant_id into reception_grant
  from ocais_private.staff_assignments a
  join public.staff_role_grants g on g.id=a.grant_id and g.revoked_at is null
  join public.staff_memberships m on m.id=a.membership_id and m.revoked_at is null
  where a.hospital_id=p_branch and a.role='receptionist' and a.active
  order by a.created_at limit 1;
  reception_ok:=reception_grant is not null;
  select p.id into schedule_evidence
  from ocais_private.staff_schedule_periods p
  join ocais_private.staff_assignments a on a.id=p.assignment_id and a.hospital_id=p.hospital_id
  where p.hospital_id=p_branch and p.active and (p.effective_to is null or p.effective_to>=current_date)
  order by p.created_at limit 1;
  select exists(select
    from ocais_private.staff_assignments a
    where a.hospital_id=p_branch and a.active and a.role in ('doctor','receptionist')
      and exists(select from ocais_private.staff_schedule_periods p
        where p.assignment_id=a.id and p.hospital_id=a.hospital_id and p.active
          and (p.effective_to is null or p.effective_to>=current_date))) into schedules_ok;
  select id into policy_evidence from ocais_private.staff_policy_versions
  where hospital_id=p_branch and assignment_id is null and superseded_at is null
  order by created_at desc limit 1;
  policy_ok:=policy_evidence is not null;
  checks:=jsonb_build_object(
    'approvedAdministrator',jsonb_build_object('passed',admin_ok,
      'reason',case when admin_ok then 'approved' else 'Approved active Administrator required' end),
    'departments',jsonb_build_object('passed',departments_ok,
      'reason',case when departments_ok then 'active' else 'Active department required' end),
    'verifiedDoctor',jsonb_build_object('passed',doctor_ok,'doctorId',doctor_assignment,
      'reason',case when doctor_ok then 'verified' else 'Verified Doctor assignment required' end),
    'receptionCoverage',jsonb_build_object('passed',reception_ok,'grantId',reception_grant,
      'reason',case when reception_ok then 'covered' else 'Reception assignment required' end),
    'schedules',jsonb_build_object('passed',schedules_ok,'periodId',schedule_evidence,
      'reason',case when schedules_ok then 'configured' else 'Effective schedules required' end),
    'policies',jsonb_build_object('passed',policy_ok,'policyId',policy_evidence,
      'reason',case when policy_ok then 'configured' else 'Hospital capacity and cutoff policy required' end)
  );
  return jsonb_build_object(
    'eligible',admin_ok and departments_ok and doctor_ok and reception_ok and schedules_ok and policy_ok,
    'revision',p_revision,'checks',checks,
    'doctorId',doctor_assignment,'receptionGrantId',reception_grant,
    'scheduleId',schedule_evidence,'policyId',policy_evidence
  );
end $$;
revoke all on function ocais_private.readiness_check(uuid,integer)
  from public,anon,authenticated,service_role;

create function ocais_private.authoritative_readiness_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare checks jsonb;
begin
  checks:=ocais_private.readiness_check(new.branch,new.revision);
  if not coalesce((checks->>'eligible')::boolean,false) then return null; end if;
  new.verified_doctor:=(checks->>'doctorId')::uuid;
  new.reception_coverage:=(checks->>'receptionGrantId')::uuid;
  new.schedule_approval:=(checks->>'scheduleId')::uuid;
  new.policy_approval:=(checks->>'policyId')::uuid;
  new.valid_until:=least(clock_timestamp()+interval '15 minutes',
    coalesce(new.valid_until,clock_timestamp()+interval '15 minutes'));
  if new.valid_until<=clock_timestamp() then new.valid_until:=clock_timestamp()+interval '15 minutes'; end if;
  return new;
end $$;
revoke all on function ocais_private.authoritative_readiness_guard()
  from public,anon,authenticated,service_role;
create trigger authoritative_readiness_guard before insert or update on ocais_private.branch_readiness
  for each row execute function ocais_private.authoritative_readiness_guard();

create function ocais_private.refresh_branch_readiness(p_branch uuid,p_source text)
returns void language plpgsql security definer set search_path='' as $$
declare
  b ocais_private.branch_cases;
  checks jsonb;
  valid timestamptz:=clock_timestamp()+interval '15 minutes';
begin
  select * into b from ocais_private.branch_cases where id=p_branch;
  if not found then return; end if;
  checks:=ocais_private.readiness_check(b.id,b.revision);
  insert into ocais_private.readiness_decisions(
    branch_id,revision,eligible,checks,valid_until,trigger_source
  ) values(b.id,b.revision,coalesce((checks->>'eligible')::boolean,false),checks->'checks',valid,p_source);
  delete from ocais_private.branch_readiness where branch=b.id;
  if coalesce((checks->>'eligible')::boolean,false)
    and b.status='verified' and b.stage in ('setup','suspended') then
    insert into ocais_private.branch_readiness(
      branch,revision,verified_doctor,reception_coverage,schedule_approval,policy_approval,valid_until
    ) values(
      b.id,b.revision,(checks->>'doctorId')::uuid,(checks->>'receptionGrantId')::uuid,
      (checks->>'scheduleId')::uuid,(checks->>'policyId')::uuid,valid
    );
  end if;
end $$;
revoke all on function ocais_private.refresh_branch_readiness(uuid,text)
  from public,anon,authenticated,service_role;

create function ocais_private.readiness_change_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare affected uuid;
begin
  affected:=coalesce(new.hospital_id,old.hospital_id);
  if affected is not null then perform ocais_private.refresh_branch_readiness(affected,tg_table_name); end if;
  return coalesce(new,old);
end $$;
revoke all on function ocais_private.readiness_change_trigger()
  from public,anon,authenticated,service_role;

create function ocais_private.branch_readiness_change_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.pending_action in ('activate','reactivate') or new.stage<>old.stage
    or new.version<>old.version then
    perform ocais_private.refresh_branch_readiness(new.id,'branch_command');
  end if;
  return new;
end $$;
revoke all on function ocais_private.branch_readiness_change_trigger()
  from public,anon,authenticated,service_role;
create trigger branch_readiness_change after update on ocais_private.branch_cases
  for each row execute function ocais_private.branch_readiness_change_trigger();

create function ocais_private.phase7c_before_boundary(p_at timestamptz,p_boundary timestamptz)
returns boolean language sql immutable set search_path='' as $$
  select p_at<p_boundary
$$;
revoke all on function ocais_private.phase7c_before_boundary(timestamptz,timestamptz)
  from public,anon,authenticated,service_role;

do $$
declare t text;
begin
  foreach t in array array[
    'staff_role_grants','staff_employment_history','staff_professional_verifications',
    'staff_assignments','staff_policy_versions','staff_schedule_periods',
    'staff_schedule_exceptions','staff_restrictions','staff_attendance_records','staff_leave_requests'
  ] loop
    if t='staff_role_grants' then
      execute 'create trigger readiness_after_change after insert or update or delete on public.staff_role_grants
        for each row execute function ocais_private.readiness_change_trigger()';
    else
      execute format('create trigger readiness_after_change after insert or update or delete on ocais_private.%I
        for each row execute function ocais_private.readiness_change_trigger()',t);
    end if;
  end loop;
end $$;

create function public.phase7c_availability(p_actor text,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  ctx jsonb;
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
  protected_count integer;
  reasons text[]:='{}';
  booking_allowed boolean:=true;
  entry_allowed boolean:=true;
  schedule_row record;
begin
  ctx:=ocais_private.phase7c_context(p_actor,false);
  if ctx is null or ctx->>'kind'<>'staff' then return null; end if;
  select * into assignment from ocais_private.staff_assignments
  where id=(p_input->>'assignmentId')::uuid and hospital_id=(ctx->>'hospitalId')::uuid and active;
  if not found then return null; end if;
  select * into membership from public.staff_memberships
  where id=assignment.membership_id and revoked_at is null;
  if not found then return null; end if;
  if ctx->>'role'<>'admin' and not (
    (ctx->>'role'=assignment.role::text and ctx->>'actorId'=membership.staff_id::text)
  ) then return null; end if;
  select * into hospital from public.hospitals where id=assignment.hospital_id and deleted_at is null;
  if hospital.id is null or not ocais_private.branch_live(hospital.id) then return null; end if;
  select * into policy from ocais_private.staff_policy_versions
  where hospital_id=hospital.id and superseded_at is null
    and (assignment_id=assignment.id or assignment_id is null)
  order by assignment_id nulls last limit 1;
  if not found then return null; end if;
  local_now:=clock_timestamp() at time zone hospital.timezone;
  target_day:=coalesce(nullif(p_input->>'date','')::date,local_now::date);
  if target_day<local_now::date then return null; end if;

  select * into schedule_row from ocais_private.staff_schedule_periods p
  where p.hospital_id=hospital.id and p.assignment_id=assignment.id and p.active
    and p.effective_from<=target_day and (p.effective_to is null or p.effective_to>=target_day)
    and extract(isodow from target_day)::smallint=any(p.weekdays)
    and not exists(select from ocais_private.staff_schedule_exceptions e
      where e.hospital_id=hospital.id and e.exception_date=target_day and e.active and e.closed
        and (e.assignment_id is null or e.assignment_id=assignment.id))
  order by p.starts_at, p.created_at desc limit 1;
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
      and r.starts_at<=clock_timestamp() and (r.ends_at is null or r.ends_at>clock_timestamp()))
    into booking_stop;
  select exists(select from ocais_private.staff_restrictions r
    where r.hospital_id=hospital.id and r.active and r.kind='break'
      and (r.assignment_id is null or r.assignment_id=assignment.id)
      and r.starts_at<=clock_timestamp() and (r.ends_at is null or r.ends_at>clock_timestamp()))
    into active_break;

  if not has_period then reasons:=array_append(reasons,'outside_schedule'); end if;
  if target_day>local_now::date then reasons:=array_append(reasons,'not_same_day'); end if;
  if not attendance_present then reasons:=array_append(reasons,'presence_unverified'); end if;
  if leave_pending then reasons:=array_append(reasons,'pending_leave'); end if;
  if leave_approved then reasons:=array_append(reasons,'approved_leave'); end if;
  if booking_stop then reasons:=array_append(reasons,'booking_stop'); end if;
  if active_break then reasons:=array_append(reasons,'break'); end if;
  if has_period and target_day=local_now::date and
    (clock_timestamp()<opening_at or
      not ocais_private.phase7c_before_boundary(clock_timestamp(),cutoff_at)) then
    reasons:=array_append(reasons,'outside_opening_window');
  end if;
  booking_allowed:=cardinality(reasons)=0;
  if active_break or not has_period or target_day>local_now::date
    or leave_pending or leave_approved or not attendance_present then entry_allowed:=false; end if;

  select count(*) into committed from public.appointments ap
  join public.staff_role_grants g on g.id=assignment.grant_id
  where ap.hospital_id=hospital.id and ap.doctor_id=g.doctor_id and ap.slot_date=target_day
    and ap.deleted_at is null and ap.state not in ('CANCELLED','COMPLETED','NO_SHOW','SKIPPED');
  protected_count:=ceil(policy.max_visits*policy.walkin_percent::numeric/100);
  if committed>=policy.max_visits then booking_allowed:=false; reasons:=array_append(reasons,'capacity_full'); end if;
  return jsonb_build_object(
    'asOf',clock_timestamp(),'date',target_day,'assignmentId',assignment.id,
    'policyRevision',policy.revision,'policyVersionId',policy.id,
    'allowed',jsonb_strip_nulls(jsonb_build_object('booking',booking_allowed,'entry',entry_allowed)),
    'reasons',to_jsonb(reasons),'freshness','fresh',
    'remaining',jsonb_build_object(
      'total',greatest(policy.max_visits-committed,0),'protectedPool',protected_count,
      'protectedUsed',0,'general',greatest(policy.max_visits-committed-protected_count,0)),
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
revoke all on function public.phase7c_availability(text,jsonb) from public,anon,authenticated;
grant execute on function public.phase7c_availability(text,jsonb) to service_role;

-- Evaluate existing setup branches under the migration source without inventing facts.
do $$
declare branch_record record;
begin
  for branch_record in select id from ocais_private.branch_cases
    where stage in ('setup','active','suspended') loop
    perform ocais_private.refresh_branch_readiness(branch_record.id,'migration:7c');
  end loop;
end $$;
