-- Phase 7C.1. Authoritative hospital staffing. Legacy tables remain history;
-- all new facts are private and mutate only through trusted commands.

alter table ocais_private.privileged_delegations
  drop constraint privileged_delegations_capability_check;
alter table ocais_private.privileged_delegations
  add constraint privileged_delegations_capability_check check (
    capability in ('request','review','execute','contain','appoint_request','appoint_review',
      'patient_recovery_request','patient_recovery_review','patient_history_request','patient_history_review',
      'branch_request','branch_review','branch_issue','staff_review')
  );

create table ocais_private.staff_departments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_by text not null,
  updated_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (id, hospital_id)
);
create unique index staff_departments_active_name
  on ocais_private.staff_departments(hospital_id, lower(name)) where active;

create table ocais_private.staff_profiles (
  staff_id uuid primary key references public.staff_identities(staff_id) on delete restrict,
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  official_email text not null check (official_email=lower(btrim(official_email))),
  mobile text,
  alternate_contact text,
  photo_ref text,
  preferred_language text check (preferred_language in ('en','hi','mr')),
  theme text check (theme in ('light','dark','system')),
  version integer not null default 1,
  updated_by text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create unique index staff_profiles_official_email
  on ocais_private.staff_profiles(official_email);

create table ocais_private.staff_grant_requests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  person_id uuid not null references ocais_private.branch_people(person) on delete restrict,
  role public.staff_role not null check (role in ('admin','doctor','receptionist')),
  employment jsonb not null check (jsonb_typeof(employment)='object'),
  maker_kind text not null check (maker_kind in ('staff','platform')),
  maker_id uuid not null,
  maker_role text not null,
  checker_kind text check (checker_kind in ('staff','platform')),
  checker_id uuid,
  checker_role text,
  state text not null default 'proposed'
    check (state in ('proposed','approved','rejected','applied')),
  decision_reason text,
  doctor_id uuid,
  applied_grant_id uuid references public.staff_role_grants(id) on delete restrict,
  version integer not null default 1,
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  applied_at timestamptz,
  unique (id, hospital_id)
);
create unique index staff_grant_requests_pending
  on ocais_private.staff_grant_requests(hospital_id, person_id, role)
  where state in ('proposed','approved');
create index staff_grant_requests_scope
  on ocais_private.staff_grant_requests(hospital_id, state, created_at);

create table ocais_private.staff_invites (
  request_id uuid primary key references ocais_private.staff_grant_requests(id) on delete restrict,
  hospital_id uuid not null,
  account_id uuid not null,
  invitation_hash text unique,
  state text not null default 'approved'
    check (state in ('approved','issued','prepared','consumed','revoked')),
  expires_at timestamptz,
  enrollment_hash text unique,
  factor_id uuid,
  encrypted_secret text,
  pin_digest text,
  issuer_kind text,
  issuer_id uuid,
  consumed_at timestamptz,
  enrollment_request uuid,
  foreign key (request_id, hospital_id)
    references ocais_private.staff_grant_requests(id, hospital_id)
);
alter table ocais_private.staff_invites
  add unique (request_id, hospital_id);

create table ocais_private.staff_professional_verifications (
  doctor_id uuid not null references public.doctors(id) on delete restrict,
  hospital_id uuid not null,
  staff_id uuid not null references public.staff_identities(staff_id) on delete restrict,
  version integer not null check (version > 0),
  state text not null check (state in ('pending','verified','rejected','revoked')),
  professional jsonb not null check (jsonb_typeof(professional)='object'),
  evidence_hash text,
  reason text,
  maker_text text not null,
  checker_text text,
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  primary key (doctor_id, hospital_id, version),
  foreign key (doctor_id, hospital_id) references public.doctors(id, hospital_id) on delete restrict
);
create index staff_professional_verifications_current
  on ocais_private.staff_professional_verifications(hospital_id, doctor_id, version desc);

create table ocais_private.staff_identity_conflicts (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  person_id uuid references ocais_private.branch_people(person) on delete restrict,
  claimed_email text not null check (claimed_email=lower(btrim(claimed_email))),
  existing_staff_id uuid references public.staff_identities(staff_id) on delete restrict,
  evidence_hash text not null,
  maker_text text not null,
  state text not null default 'open' check (state in ('open','resolved','rejected')),
  checker_text text,
  resolution text,
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz
);
create index staff_identity_conflicts_open
  on ocais_private.staff_identity_conflicts(hospital_id, state, created_at);

create table ocais_private.staff_protected_requests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  target_staff_id uuid not null references public.staff_accounts(id) on delete restrict,
  target_grant_id uuid references public.staff_role_grants(id) on delete restrict,
  action text not null check (action in ('credential_reset','shared_suspend','admin_remove')),
  reason text not null check (length(btrim(reason)) between 1 and 300),
  target_version bytea not null,
  maker_proof uuid[] not null check (cardinality(maker_proof)=4),
  checker_proof uuid[] check (cardinality(checker_proof)=4),
  decision_reason text check (length(btrim(decision_reason)) between 1 and 300),
  state text not null default 'proposed' check (state in ('proposed','applied','rejected')),
  version integer not null default 1,
  request_id uuid not null,
  decision_request_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  check ((target_grant_id is not null)=(action='admin_remove')),
  check (checker_proof is null or
    (maker_proof[1]<>checker_proof[1] and maker_proof[4]<>checker_proof[4])),
  check ((state='proposed' and num_nonnulls(checker_proof,decision_reason,decision_request_id,decided_at)=0)
    or (state<>'proposed' and num_nonnulls(checker_proof,decision_reason,decision_request_id,decided_at)=4))
);
create index staff_protected_requests_scope
  on ocais_private.staff_protected_requests(hospital_id,created_at desc);

-- Governed functions run as their owner. Legacy Data API writes cannot stand in for a decision.
create function ocais_private.guard_protected_staff_write()
returns trigger language plpgsql set search_path='' as $$
begin
  if current_user not in ('anon','authenticated','service_role') then return new; end if;
  if tg_table_name='staff_accounts' then
    if row(new.disabled_at,new.deleted_at,new.role,new.hospital_id)
         is distinct from row(old.disabled_at,old.deleted_at,old.role,old.hospital_id)
      and ('admin' in (old.role,new.role) or exists(select from public.staff_identities i where i.staff_id=old.id))
      then raise insufficient_privilege using message='Staff scope requires a governed transition'; end if;
  elsif tg_table_name='staff_identities' then
    if new.revoked_at is distinct from old.revoked_at then
      raise insufficient_privilege using message='Staff identity requires a governed transition';
    end if;
  elsif tg_table_name='staff_memberships' then
    if row(new.revoked_at,new.approval_audit_id) is distinct from row(old.revoked_at,old.approval_audit_id)
      and exists(select from public.staff_role_grants g where g.membership_id=old.id
        and g.role='admin' and g.revoked_at is null)
      then raise insufficient_privilege using message='Administrator scope requires a governed transition'; end if;
  elsif old.role='admin' and row(new.revoked_at,new.approval_audit_id,new.revocation_audit_id)
      is distinct from row(old.revoked_at,old.approval_audit_id,old.revocation_audit_id) then
    raise insufficient_privilege using message='Administrator grant requires a governed transition';
  end if;
  return new;
end $$;
revoke all on function ocais_private.guard_protected_staff_write() from public,anon,authenticated,service_role;
create trigger guard_protected_staff_write before update on public.staff_accounts
  for each row execute function ocais_private.guard_protected_staff_write();
create trigger guard_protected_staff_write before update on public.staff_identities
  for each row execute function ocais_private.guard_protected_staff_write();
create trigger guard_protected_staff_write before update on public.staff_memberships
  for each row execute function ocais_private.guard_protected_staff_write();
create trigger guard_protected_staff_write before update on public.staff_role_grants
  for each row execute function ocais_private.guard_protected_staff_write();

create table ocais_private.staff_streams (
  hospital_id uuid primary key references public.hospitals(id) on delete restrict,
  revision bigint not null default 0
);
create table ocais_private.staff_events (
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  revision bigint not null,
  event_id uuid unique not null default gen_random_uuid(),
  kind text not null,
  actor_text text not null,
  request_id uuid not null,
  occurred_at timestamptz not null default clock_timestamp(),
  payload jsonb not null default '{}'::jsonb,
  primary key (hospital_id, revision)
);
create table ocais_private.staff_commands (
  actor_key text not null,
  request_id uuid not null,
  fingerprint bytea not null,
  result jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (actor_key, request_id)
);

alter table public.staff_role_grants
  add constraint staff_role_grants_id_hospital_key unique (id, hospital_id);

do $$
declare t text;
begin
  foreach t in array array[
    'staff_departments','staff_profiles','staff_grant_requests','staff_invites',
    'staff_professional_verifications','staff_identity_conflicts','staff_protected_requests',
    'staff_streams','staff_events','staff_commands'
  ] loop
    execute format('alter table ocais_private.%I enable row level security', t);
    execute format('revoke all on ocais_private.%I from public, anon, authenticated, service_role', t);
    execute format('create policy phase7c_private_deny on ocais_private.%I as restrictive for all to anon, authenticated using (false) with check (false)', t);
  end loop;
end $$;

create table ocais_private.staff_employment_history (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  membership_id uuid not null,
  department_id uuid,
  designation text not null,
  engagement_type text not null check (engagement_type in ('owner','permanent','visiting','consultant','contract','temporary')),
  joining_date date not null,
  end_date date,
  shift_reference text,
  counter_reference text,
  version integer not null check (version>0),
  effective_from timestamptz not null default clock_timestamp(),
  effective_to timestamptz,
  created_by text not null,
  ended_by text,
  created_at timestamptz not null default clock_timestamp(),
  check (end_date is null or end_date>=joining_date),
  foreign key (membership_id,hospital_id) references public.staff_memberships(id,hospital_id) on delete restrict,
  unique (membership_id,version)
);
create unique index staff_employment_current on ocais_private.staff_employment_history(membership_id)
  where effective_to is null;
create index staff_employment_scope on ocais_private.staff_employment_history(hospital_id,department_id);
alter table ocais_private.staff_employment_history enable row level security;
revoke all on ocais_private.staff_employment_history from public,anon,authenticated,service_role;
create policy phase7c_private_deny on ocais_private.staff_employment_history
  as restrictive for all to anon,authenticated using(false) with check(false);

create function ocais_private.seed_staff_profile_history()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  account public.staff_accounts;
  branch_profile jsonb;
begin
  select * into account from public.staff_accounts where id=new.staff_id;
  select r.profile into branch_profile from ocais_private.branch_revisions r
  where r.branch=new.hospital_id order by r.revision desc limit 1;
  if account.id is null then return new; end if;
  insert into ocais_private.staff_profiles(staff_id,full_name,official_email,mobile,updated_by)
  values(account.id,account.full_name,lower(coalesce(
      account.email,
      branch_profile->>'email',
      (select u.email from auth.users u where u.id=account.auth_user_id),
      'staff-'||account.id::text||'@ocais.invalid')),
    nullif(branch_profile->>'mobile',''),'membership:'||new.id::text)
  on conflict(staff_id) do nothing;
  insert into ocais_private.staff_employment_history(
    hospital_id,membership_id,designation,engagement_type,joining_date,version,created_by
  ) values(
    new.hospital_id,new.id,coalesce(branch_profile->>'adminDesignation',account.role::text),
    case lower(coalesce(branch_profile->>'employment','permanent'))
      when 'owner' then 'owner' when 'visiting' then 'visiting' when 'consultant' then 'consultant'
      when 'contract' then 'contract' when 'temporary' then 'temporary' else 'permanent' end,
    coalesce(nullif(branch_profile->>'joining','')::date,current_date),1,'membership:'||new.id::text
  ) on conflict do nothing;
  return new;
end $$;
revoke all on function ocais_private.seed_staff_profile_history()
  from public,anon,authenticated,service_role;
create trigger seed_staff_profile_history after insert on public.staff_memberships
  for each row execute function ocais_private.seed_staff_profile_history();

create function ocais_private.phase7c_context(p_actor text, p_write boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  s public.app_sessions;
  identity_data jsonb;
  native uuid;
  proof uuid[];
begin
  if p_actor is null or p_actor !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into s from public.app_sessions
  where token_hash=p_actor and portal='hospital' and expires_at>clock_timestamp();
  if found then
    if not ocais_private.staff_clock_valid(s,clock_timestamp()) then return null; end if;
    identity_data := ocais_private.portal_session_identity(s);
    if identity_data is null or identity_data->>'staffId' is null then return null; end if;
    return jsonb_build_object(
      'kind','staff','actorId',identity_data->>'staffId','role',identity_data->>'role',
      'hospitalId',identity_data->>'hospitalId','doctorId',identity_data->>'doctorId',
      'key','staff:'||(identity_data->>'staffId'));
  end if;
  native := ocais_private.privileged_native_session(p_actor);
  if native is null then return null; end if;
  proof := ocais_private.privileged_actor(native,null,'staff_review',p_write);
  if not ocais_private.branch_proof(proof,'staff_review') then return null; end if;
  return jsonb_build_object(
    'kind','platform','actorId',proof[4],'role','superadmin','hospitalId',null,
    'personId',proof[1],'key','platform:'||proof[4]);
end $$;
revoke all on function ocais_private.phase7c_context(text,boolean)
  from public,anon,authenticated,service_role;

create function ocais_private.phase7c_valid_employment(p_role public.staff_role,p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare k text;
begin
  if jsonb_typeof(p) is distinct from 'object' then return false; end if;
  foreach k in array array['employeeId','designation','engagementType','joiningDate'] loop
    if nullif(btrim(p->>k),'') is null or jsonb_typeof(p->k)<>'string' then return false; end if;
  end loop;
  if length(btrim(p->>'employeeId'))>64 or length(btrim(p->>'designation'))>120
    or p->>'engagementType' not in ('owner','permanent','visiting','consultant','contract','temporary')
    or p->'authorizedConfirmation' is distinct from 'true'::jsonb then return false; end if;
  if nullif(p->>'endDate','') is not null
    and nullif(p->>'endDate','')::date < (p->>'joiningDate')::date then return false; end if;
  if p_role='doctor' then
    foreach k in array array['professionalTitle','primarySpecialty','qualifications',
      'registrationNumber','registrationAuthority'] loop
      if nullif(btrim(p->>k),'') is null then return false; end if;
    end loop;
    if nullif(btrim(coalesce(p->>'departmentId',p->>'department')),'') is null then return false; end if;
  end if;
  perform (p->>'joiningDate')::date;
  return true;
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
  return false;
end $$;
revoke all on function ocais_private.phase7c_valid_employment(public.staff_role,jsonb)
  from public,anon,authenticated,service_role;

create function ocais_private.phase7c_valid_professional(p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare k text;
begin
  if jsonb_typeof(p) is distinct from 'object' then return false; end if;
  foreach k in array array['professionalTitle','primarySpecialty','qualifications',
    'registrationNumber','registrationAuthority','experienceYears','languages'] loop
    if p->k is null or jsonb_typeof(p->k)='null' then return false; end if;
  end loop;
  if jsonb_typeof(p->'experienceYears')<>'number' or (p->>'experienceYears')::integer not between 0 and 80
    or jsonb_typeof(p->'languages')<>'array' or jsonb_array_length(p->'languages')=0 then return false; end if;
  return true;
exception when numeric_value_out_of_range then return false;
end $$;
revoke all on function ocais_private.phase7c_valid_professional(jsonb)
  from public,anon,authenticated,service_role;

create function ocais_private.phase7c_emit(
  p_hospital uuid,p_actor text,p_request uuid,p_kind text,p_payload jsonb
) returns bigint language plpgsql security definer set search_path='' as $$
declare v_revision bigint;
begin
  insert into ocais_private.staff_streams(hospital_id,revision)
  values(p_hospital,1)
  on conflict(hospital_id) do update set revision=staff_streams.revision+1
  returning staff_streams.revision into v_revision;
  insert into ocais_private.staff_events(hospital_id,revision,kind,actor_text,request_id,payload)
  values(p_hospital,v_revision,p_kind,p_actor,p_request,coalesce(p_payload,'{}'::jsonb));
  return v_revision;
end $$;
revoke all on function ocais_private.phase7c_emit(uuid,text,uuid,text,jsonb)
  from public,anon,authenticated,service_role;

create function ocais_private.phase7c_department_id(p_hospital uuid,p_name text)
returns uuid language sql stable security definer set search_path='' as $$
  select id from ocais_private.staff_departments
  where hospital_id=p_hospital and active and lower(name)=lower(btrim(p_name))
  order by created_at limit 1
$$;
revoke all on function ocais_private.phase7c_department_id(uuid,text)
  from public,anon,authenticated,service_role;

create function ocais_private.phase7c_apply_grant(
  p_request_id uuid,p_request uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r ocais_private.staff_grant_requests;
  person ocais_private.branch_people;
  account public.staff_accounts;
  membership uuid;
  grant_id uuid;
  doctor uuid;
  audit_id uuid;
  prior ocais_private.staff_employment_history;
  department uuid;
  professional jsonb;
  result jsonb;
begin
  select * into r from ocais_private.staff_grant_requests
  where id=p_request_id and state='approved' for update;
  if not found then return null; end if;
  select * into person from ocais_private.branch_people
  where branch_people.person=r.person_id and revoked_at is null for update;
  select * into account from public.staff_accounts
  where id=person.staff_id and hospital_id=r.hospital_id and disabled_at is null and deleted_at is null
  for update;
  if person.staff_id is null or account.id is null then return null; end if;
  if exists(select from public.staff_role_grants
    join public.staff_memberships m on m.id=staff_role_grants.membership_id
    where m.staff_id=account.id and m.hospital_id=r.hospital_id
      and staff_role_grants.role=r.role and staff_role_grants.revoked_at is null)
    then return null; end if;

  select id into membership from public.staff_memberships
  where staff_id=account.id and hospital_id=r.hospital_id for update;
  if membership is null then
    membership := gen_random_uuid();
    insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id,request_id)
    values(gen_random_uuid(),r.hospital_id,r.checker_id,r.checker_role,
      'staff_membership_approved','authentication',membership,p_request);
    select id into audit_id from public.audit_logs
    where entity_id=membership and action='staff_membership_approved' order by created_at desc limit 1;
    insert into public.staff_memberships(id,hospital_id,staff_id,employee_id,approval_audit_id)
    values(membership,r.hospital_id,account.id,btrim(r.employment->>'employeeId'),audit_id);
  end if;

  department := nullif(r.employment->>'departmentId','')::uuid;
  select * into prior from ocais_private.staff_employment_history
  where membership_id=membership and effective_to is null for update;
  if prior.id is not null then
    update ocais_private.staff_employment_history
    set effective_to=clock_timestamp(), ended_by=r.maker_kind||':'||r.maker_id
    where id=prior.id;
  end if;
  insert into ocais_private.staff_employment_history(
    hospital_id,membership_id,department_id,designation,engagement_type,joining_date,end_date,
    shift_reference,counter_reference,version,effective_from,created_by
  ) values(
    r.hospital_id,membership,department,
    case when r.role='doctor' then (r.employment->>'professionalTitle')||' · '||(r.employment->>'primarySpecialty')
      else r.employment->>'designation' end,
    r.employment->>'engagementType',(r.employment->>'joiningDate')::date,
    nullif(r.employment->>'endDate','')::date,r.employment->>'shift',r.employment->>'counter',
    coalesce(prior.version,0)+1,clock_timestamp(),r.maker_kind||':'||r.maker_id
  );

  doctor := r.doctor_id;
  if r.role='doctor' and doctor is null then
    doctor := gen_random_uuid();
    insert into public.doctors(id,hospital_id,full_name,specialization,qualifications,experience_years,cabin_number)
    values(doctor,r.hospital_id,account.full_name,r.employment->>'primarySpecialty',
      r.employment->>'qualifications',coalesce((r.employment->>'experienceYears')::integer,0),'UNASSIGNED');
  end if;
  if r.role='doctor' then
    professional := jsonb_build_object(
      'professionalTitle',r.employment->>'professionalTitle',
      'primarySpecialty',r.employment->>'primarySpecialty',
      'qualifications',r.employment->>'qualifications',
      'registrationNumber',r.employment->>'registrationNumber',
      'registrationAuthority',r.employment->>'registrationAuthority',
      'experienceYears',coalesce(r.employment->'experienceYears','0'::jsonb),
      'languages',coalesce(r.employment->'languages','[]'::jsonb),
      'additionalSpecialties',coalesce(r.employment->'additionalSpecialties','[]'::jsonb),
      'institution',r.employment->>'institution','qualificationYear',r.employment->>'qualificationYear',
      'registrationIssueDate',r.employment->>'registrationIssueDate',
      'registrationExpiryDate',r.employment->>'registrationExpiryDate',
      'biography',r.employment->>'biography','certifications',coalesce(r.employment->'certifications','[]'::jsonb));
    if not exists(select from ocais_private.staff_professional_verifications
      where doctor_id=doctor and hospital_id=r.hospital_id) then
      insert into ocais_private.staff_professional_verifications(
        doctor_id,hospital_id,staff_id,version,state,professional,maker_text
      ) values(doctor,r.hospital_id,account.id,1,'pending',professional,r.maker_kind||':'||r.maker_id);
    end if;
  end if;

  grant_id := gen_random_uuid();
  insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id,request_id)
  values(gen_random_uuid(),r.hospital_id,r.checker_id,r.checker_role,
    'staff_role_approved','authentication',grant_id,p_request);
  select id into audit_id from public.audit_logs
  where entity_id=grant_id and action='staff_role_approved' order by created_at desc limit 1;
  insert into public.staff_role_grants(
    id,membership_id,hospital_id,role,doctor_id,approval_audit_id
  ) values(grant_id,membership,r.hospital_id,r.role,doctor,audit_id);
  update ocais_private.staff_grant_requests
  set state='applied',doctor_id=doctor,applied_grant_id=grant_id,applied_at=clock_timestamp()
  where id=r.id;
  result:=jsonb_build_object('grantId',grant_id,'membershipId',membership,'staffId',account.id);
  return result;
end $$;
revoke all on function ocais_private.phase7c_apply_grant(uuid,uuid)
  from public,anon,authenticated,service_role;

-- Capture the verified anchor and its full scope without persisting credential material.
create function ocais_private.phase7c_protected_target_version(p_staff uuid)
returns bytea language sql stable set search_path='' as $$
  select extensions.digest(jsonb_build_array(a.auth_user_id,a.credential_version,a.hospital_id,
    a.role,i.scope_version,f.id,f.encrypted_secret,b.person,b.verification_ref,v.person_id,v.version,
    (select jsonb_agg(jsonb_build_array(m.id,m.scope_version) order by m.id)
      from public.staff_memberships m where m.staff_id=a.id),
    (select jsonb_agg(jsonb_build_array(g.id,g.scope_version) order by g.id)
      from public.staff_role_grants g join public.staff_memberships m on m.id=g.membership_id
      where m.staff_id=a.id))::text,'sha256')
  from public.staff_accounts a
  join public.staff_identities i on i.staff_id=a.id and i.revoked_at is null
  join auth.users u on u.id=a.auth_user_id and u.deleted_at is null and u.banned_until is null
    and not u.is_anonymous and u.raw_app_meta_data->>'ocais_reserved'='v1'
    and u.email='hospital-'||a.id||'@staff.ocais.invalid'
  join public.auth_factors f on f.account_id=a.id and f.portal='hospital'
  left join ocais_private.branch_people b on b.staff_id=a.id
  left join ocais_private.verified_operators v on v.staff_id=a.id
  where a.id=p_staff and a.disabled_at is null and a.deleted_at is null
    and (b.person is null or b.revoked_at is null)
$$;
revoke all on function ocais_private.phase7c_protected_target_version(uuid)
  from public,anon,authenticated,service_role;

create function public.phase7c_command(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare
  ctx jsonb;
  actor_key text;
  op text := p_input->>'action';
  req uuid := nullif(p_input->>'request','')::uuid;
  digest bytea;
  prior_cmd ocais_private.staff_commands;
  result jsonb;
  hospital uuid;
  version_value integer;
  department ocais_private.staff_departments;
  person ocais_private.branch_people;
  claim ocais_private.staff_identity_conflicts;
  request_row ocais_private.staff_grant_requests;
  grant_row public.staff_role_grants;
  invite ocais_private.staff_invites;
  protected ocais_private.staff_protected_requests;
  target public.staff_accounts;
  target_version bytea;
  protected_action text := p_input->>'operation';
  actor_proof uuid[];
  audit_id uuid;
  normalized text;
  department_id uuid;
  professional jsonb;
  verification_version integer;
begin
  if p_actor is null or op is null or jsonb_typeof(p_input)<>'object' then return null; end if;
  if op in ('protected_propose','protected_decide') then
    perform ocais_private.lock_administrator_guard();
    actor_proof:=ocais_private.privileged_actor(
      ocais_private.privileged_native_session(p_actor),null,'staff_review',true);
    if not ocais_private.branch_proof(actor_proof,'staff_review') then return null; end if;
  end if;
  ctx:=ocais_private.phase7c_context(p_actor,op not in ('list','read','protected_list'));
  if ctx is null then return null; end if;
  actor_key:=ctx->>'key';
  hospital:=nullif(ctx->>'hospitalId','')::uuid;

  if op='list' then
    if ctx->>'kind'='staff' then
      return jsonb_build_object(
        'asOf',clock_timestamp(),
        'actor',ctx,
        'departments',case when ctx->>'role'='admin' then
          coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'active',active,'version',version)
            order by name) from ocais_private.staff_departments where hospital_id=hospital),'[]'::jsonb)
          else '[]'::jsonb end,
        'policies',case when ctx->>'role'='admin' then
          coalesce((select jsonb_agg(to_jsonb(p)) from ocais_private.staff_policy_versions p
            where hospital_id=hospital),'[]'::jsonb)
          else '[]'::jsonb end,
        'staff',coalesce((select jsonb_agg(jsonb_build_object(
            'membershipId',m.id,'staffId',a.id,'employeeId',m.employee_id,
            'fullName',sp.full_name,'officialEmail',sp.official_email,
            'active',m.revoked_at is null and a.disabled_at is null,
            'roles',coalesce((select jsonb_agg(jsonb_build_object(
              'grantId',g.id,'role',g.role,'doctorId',g.doctor_id,'active',g.revoked_at is null)
              order by g.role) from public.staff_role_grants g where g.membership_id=m.id),'[]'::jsonb))
          order by sp.full_name)
          from public.staff_memberships m
          join public.staff_accounts a on a.id=m.staff_id
          join ocais_private.staff_profiles sp on sp.staff_id=a.id
          where m.hospital_id=hospital
            and (ctx->>'role'='admin' or m.staff_id=(ctx->>'actorId')::uuid)),'[]'::jsonb),
        'requests',case when ctx->>'role'='admin' then
          coalesce((select jsonb_agg(jsonb_build_object(
            'id',r.id,'role',r.role,'state',r.state,'version',r.version,
            'fullName',bp.full_name,'officialEmail',bp.email,
            'appliedGrantId',r.applied_grant_id,'doctorId',r.doctor_id)
            order by r.created_at desc)
            from ocais_private.staff_grant_requests r
            join ocais_private.branch_people bp on bp.person=r.person_id
            where r.hospital_id=hospital and r.state in ('proposed','approved')),'[]'::jsonb)
          else '[]'::jsonb end,
        'assignments',coalesce((select jsonb_agg(jsonb_build_object(
            'id',sa.id,'grantId',sa.grant_id,'role',sa.role,'title',sa.title,'active',sa.active,
            'doctorId',g.doctor_id,
            'periods',coalesce((select jsonb_agg(jsonb_build_object(
              'id',p.id,'weekdays',p.weekdays,'startsAt',p.starts_at,'endsAt',p.ends_at,
              'effectiveFrom',p.effective_from,'effectiveTo',p.effective_to,
              'cabinReference',p.cabin_reference,'breaks',p.breaks)
              order by p.created_at) from ocais_private.staff_schedule_periods p
              where p.assignment_id=sa.id and p.active),'[]'::jsonb))
          order by sa.role,sa.created_at)
          from ocais_private.staff_assignments sa
          join public.staff_role_grants g on g.id=sa.grant_id
          where sa.hospital_id=hospital and sa.active
            and (ctx->>'role'='admin' or g.membership_id in
              (select id from public.staff_memberships where staff_id=(ctx->>'actorId')::uuid))
          ),'[]'::jsonb),
        'leave',coalesce((select jsonb_agg(to_jsonb(l)) from ocais_private.staff_leave_requests l
          where hospital_id=hospital and ((ctx->>'role'='admin') or l.staff_id=(ctx->>'actorId')::uuid)),'[]'::jsonb),
        'attendance',coalesce((select jsonb_agg(jsonb_build_object(
            'id',ar.id,'staffId',ar.staff_id,'assignmentId',ar.assignment_id,'workDate',ar.work_date,
            'status',ar.status,'source',ar.source,'verifiedAt',ar.verified_at,
            'correctionOf',ar.correction_of)
          order by ar.work_date desc,ar.created_at desc)
          from ocais_private.staff_attendance_records ar
          where ar.hospital_id=hospital and ar.superseded_at is null
            and ((ctx->>'role'='admin') or ar.staff_id=(ctx->>'actorId')::uuid)),'[]'::jsonb)
      );
    end if;
    return jsonb_build_object('asOf',clock_timestamp(),'actor',ctx);
  end if;
  if op='protected_list' then
    if ctx->>'kind'<>'platform' or hospital is not null then return null; end if;
    return coalesce((select jsonb_agg(jsonb_build_object(
      'id',r.id,'operation',r.action,'targetStaffId',r.target_staff_id,'grantId',r.target_grant_id,
      'state',r.state,'version',r.version,'reason',r.reason,'decisionReason',r.decision_reason,
      'proposedAt',r.created_at,'decidedAt',r.decided_at,'canReview',r.state='proposed'
        and r.maker_proof[1]::text<>ctx->>'personId' and r.maker_proof[4]::text<>ctx->>'actorId')
      order by r.created_at desc)
      from (select * from ocais_private.staff_protected_requests
        where hospital_id=(p_input->>'hospitalId')::uuid order by created_at desc limit 100) r),'[]'::jsonb);
  end if;
  if req is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor_key||':'||req::text,7487));
  digest:=extensions.digest((p_input-'invitation'-'enrollment')::text,'sha256');
  select * into prior_cmd from ocais_private.staff_commands
  where staff_commands.actor_key=actor_key and staff_commands.request_id=req;
  if found then
    if prior_cmd.fingerprint=digest then return prior_cmd.result; end if;
    return null;
  end if;

  if op='department_upsert' then
    if ctx->>'kind'<>'staff' or ctx->>'role'<>'admin' then return null; end if;
    if nullif(p_input->>'hospitalId','') is not null
      and p_input->>'hospitalId'<>hospital::text then return null; end if;
    version_value:=nullif(p_input->>'version','')::integer;
    normalized:=btrim(p_input->>'name');
    if version_value is null or length(normalized) not between 1 and 100 then return null; end if;
    if nullif(p_input->>'id','') is null then
      if version_value<>0 or exists(select from ocais_private.staff_departments
        where hospital_id=hospital and active and lower(name)=lower(normalized)) then return null; end if;
      insert into ocais_private.staff_departments(hospital_id,name,created_by,updated_by)
      values(hospital,normalized,actor_key,actor_key) returning * into department;
    else
      select * into department from ocais_private.staff_departments
      where id=(p_input->>'id')::uuid and hospital_id=hospital for update;
      if not found or department.version<>version_value
        or exists(select from ocais_private.staff_departments d
          where d.hospital_id=hospital and d.active and d.id<>department.id and lower(d.name)=lower(normalized))
        then return null; end if;
      update ocais_private.staff_departments
      set name=normalized,active=true,version=version+1,updated_by=actor_key,updated_at=clock_timestamp()
      where id=department.id returning * into department;
    end if;
    result:=jsonb_build_object('outcome','saved','id',department.id,'name',department.name,'version',department.version);
    perform ocais_private.phase7c_emit(hospital,actor_key,req,'DepartmentSaved',result);
  elsif op='department_deactivate' then
    if ctx->>'kind'<>'staff' or ctx->>'role'<>'admin' then return null; end if;
    version_value:=nullif(p_input->>'version','')::integer;
    select * into department from ocais_private.staff_departments
    where id=(p_input->>'id')::uuid and hospital_id=hospital for update;
    if not found or department.version<>version_value or not department.active then return null; end if;
    update ocais_private.staff_departments
    set active=false,version=version+1,updated_by=actor_key,updated_at=clock_timestamp()
    where id=department.id returning * into department;
    result:=jsonb_build_object('outcome','deactivated','id',department.id,'version',department.version);
    perform ocais_private.phase7c_emit(hospital,actor_key,req,'DepartmentDeactivated',result);
  elsif op='staff_register' then
    if ctx->>'kind'<>'staff' or ctx->>'role'<>'admin' then return null; end if;
    select * into person from ocais_private.branch_people
    where email=lower(btrim(p_input->>'email')) and revoked_at is null for update;
    if not found then
      if nullif(btrim(p_input->>'fullName'),'') is null
        or (p_input->>'verificationEvidence') !~ '^[a-f0-9]{64}$' then return null; end if;
      insert into ocais_private.branch_people(person,email,full_name,verification_ref)
      values(gen_random_uuid(),lower(btrim(p_input->>'email')),btrim(p_input->>'fullName'),gen_random_uuid())
      returning * into person;
      insert into public.audit_logs(hospital_id,user_id,role,action,entity_type,entity_id,request_id,metadata)
      values(hospital,(ctx->>'actorId')::uuid,'admin','staff_identity_evidence_recorded',
        'staff_identity',person.person,req,jsonb_build_object('evidenceDigest',p_input->>'verificationEvidence'));
    end if;
    if exists(select from ocais_private.staff_profiles
      where official_email=person.email and staff_id is distinct from person.staff_id) then
      insert into ocais_private.staff_identity_conflicts(
        hospital_id,person_id,claimed_email,existing_staff_id,evidence_hash,maker_text
      ) select hospital,person.person,person.email,s.staff_id,
          extensions.digest(nullif(p_input->>'verificationEvidence','')::text,'sha256'),actor_key
        from ocais_private.staff_profiles s where s.official_email=person.email limit 1
      returning * into claim;
      result:=jsonb_build_object('outcome','restricted','conflict',claim.id);
    else
      if not ocais_private.phase7c_valid_employment((p_input->>'role')::public.staff_role,p_input->'employment')
        then return null; end if;
      department_id:=ocais_private.phase7c_department_id(hospital,p_input->'employment'->>'department');
      if p_input->'employment'->>'department' is not null and department_id is null then return null; end if;
      if p_input->>'role'='doctor' and department_id is null then return null; end if;
      insert into ocais_private.staff_grant_requests(
        hospital_id,person_id,role,employment,maker_kind,maker_id,maker_role,request_id
      ) values(
        hospital,person.person,(p_input->>'role')::public.staff_role,
        p_input->'employment'||jsonb_build_object('departmentId',department_id),
        ctx->>'kind',(ctx->>'actorId')::uuid,ctx->>'role',req
      ) returning * into request_row;
      result:=jsonb_build_object('outcome','proposed','id',request_row.id,'role',request_row.role,'version',1);
      perform ocais_private.phase7c_emit(hospital,actor_key,req,'StaffProposed',result);
    end if;
  elsif op='grant_decide' then
    select * into request_row from ocais_private.staff_grant_requests
    where id=(p_input->>'id')::uuid for update;
    if not found or request_row.version<>nullif(p_input->>'version','')::integer
      or request_row.state<>'proposed' or nullif(btrim(p_input->>'reason'),'') is null
      or p_input->>'decision' not in ('approve','reject') then return null; end if;
    if request_row.role='admin' then
      if ctx->>'kind'<>'platform' then return null; end if;
    elsif ctx->>'kind'='staff' then
      if ctx->>'role'<>'admin' or ctx->>'hospitalId'<>request_row.hospital_id::text then return null; end if;
    elsif ctx->>'kind'<>'platform' then return null;
    end if;
    if (ctx->>'kind'=request_row.maker_kind and ctx->>'actorId'=request_row.maker_id::text)
      or (ctx->>'kind'='platform' and ctx->>'personId'=request_row.maker_id::text) then return null; end if;
    update ocais_private.staff_grant_requests
    set state=case when p_input->>'decision'='approve' then 'approved' else 'rejected' end,
      checker_kind=ctx->>'kind',checker_id=(ctx->>'actorId')::uuid,checker_role=ctx->>'role',
      decision_reason=btrim(p_input->>'reason'),version=version+1,decided_at=clock_timestamp()
    where id=request_row.id returning * into request_row;
    if request_row.state='approved' then
      select * into person from ocais_private.branch_people
      where branch_people.person=request_row.person_id and revoked_at is null;
      if not found then return null; end if;
      insert into ocais_private.staff_invites(request_id,hospital_id,account_id)
      values(request_row.id,request_row.hospital_id,
        coalesce(person.staff_id,gen_random_uuid()))
      on conflict(request_id) do nothing;
    end if;
    result:=jsonb_build_object('outcome',request_row.state,'id',request_row.id,'version',request_row.version);
    perform ocais_private.phase7c_emit(request_row.hospital_id,actor_key,req,'GrantDecided',result);
  elsif op='grant_apply' then
    if ctx->>'kind'<>'staff' or ctx->>'role'<>'admin' then return null; end if;
    select * into request_row from ocais_private.staff_grant_requests
    where id=(p_input->>'id')::uuid and hospital_id=hospital and state='approved';
    if not found then return null; end if;
    result:=ocais_private.phase7c_apply_grant(request_row.id,req);
    if result is null then return null; end if;
    result:=result||jsonb_build_object('outcome','applied');
    perform ocais_private.phase7c_emit(hospital,actor_key,req,'GrantApplied',result);
  elsif op='staff_invite' then
    if ctx->>'kind'='staff' and (ctx->>'role'<>'admin' or ctx->>'hospitalId'<>hospital::text) then return null; end if;
    if ctx->>'kind' not in ('staff','platform') then return null; end if;
    select * into request_row from ocais_private.staff_grant_requests
    where id=(p_input->>'id')::uuid and state='approved' for update;
    if not found or (ctx->>'kind'='staff' and request_row.hospital_id<>hospital) then return null; end if;
    if (p_input->>'invitation') !~ '^[a-f0-9]{64}$' then return null; end if;
    update ocais_private.staff_invites
    set state='issued',invitation_hash=p_input->>'invitation',expires_at=clock_timestamp()+interval '15 minutes',
      issuer_kind=ctx->>'kind',issuer_id=(ctx->>'actorId')::uuid
    where request_id=request_row.id and state in ('approved','issued','prepared') returning * into invite;
    if not found then return null; end if;
    result:=jsonb_build_object('outcome','issued','id',request_row.id,'expiresAt',invite.expires_at,
      'invitationDigest',invite.invitation_hash);
    perform ocais_private.phase7c_emit(request_row.hospital_id,actor_key,req,'StaffInvited',result);
  elsif op='grant_revoke' then
    select g.* into grant_row from public.staff_role_grants g
    where g.id=(p_input->>'grantId')::uuid for update;
    if not found or grant_row.revoked_at is not null or nullif(btrim(p_input->>'reason'),'') is null
      then return null; end if;
    if grant_row.role='admin' then return null;
    elsif ctx->>'kind'<>'staff' or ctx->>'role'<>'admin'
      or ctx->>'hospitalId'<>grant_row.hospital_id::text then return null;
    end if;
    insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id,request_id,metadata)
    values(gen_random_uuid(),grant_row.hospital_id,(ctx->>'actorId')::uuid,ctx->>'role',
      'staff_role_revoked','authentication',grant_row.id,req,jsonb_build_object('reason',btrim(p_input->>'reason')))
    returning id into audit_id;
    update public.staff_role_grants
    set revoked_at=clock_timestamp(),
      revocation_audit_id=audit_id
    where id=grant_row.id returning * into grant_row;
    result:=jsonb_build_object('outcome','revoked','grantId',grant_row.id);
    perform ocais_private.phase7c_emit(grant_row.hospital_id,actor_key,req,'GrantRevoked',result);
  elsif op='professional_verify' then
    select g.* into grant_row from public.staff_role_grants g
    join public.staff_memberships m on m.id=g.membership_id
    where g.doctor_id=(p_input->>'doctorId')::uuid and g.hospital_id=hospital
      and g.role='doctor' and g.revoked_at is null for share;
    if not found or p_input->>'state' not in ('verified','rejected')
      or (p_input->>'evidence') !~ '^[a-f0-9]{64}$' then return null; end if;
    professional:=p_input->'professional';
    if p_input->>'state'='verified' and not ocais_private.phase7c_valid_professional(professional)
      then return null; end if;
    if ctx->>'kind'='staff' then
      if ctx->>'role'<>'admin' or ctx->>'hospitalId'<>hospital::text
        or (ctx->>'actorId')::uuid=(select m.staff_id from public.staff_memberships m where m.id=grant_row.membership_id)
        then return null; end if;
    elsif ctx->>'kind'<>'platform' then return null;
    end if;
    select coalesce(max(v.version),0)+1 into verification_version
    from ocais_private.staff_professional_verifications v
    where v.doctor_id=(p_input->>'doctorId')::uuid and v.hospital_id=hospital;
    insert into ocais_private.staff_professional_verifications(
      doctor_id,hospital_id,staff_id,version,state,professional,evidence_hash,reason,maker_text,
      checker_text,decided_at
    ) select g.doctor_id,g.hospital_id,m.staff_id,verification_version,p_input->>'state',
        professional,p_input->>'evidence',btrim(p_input->>'reason'),
        coalesce((select maker_text from ocais_private.staff_professional_verifications
          where doctor_id=grant_row.doctor_id and hospital_id=hospital order by version desc limit 1),
          actor_key),actor_key,clock_timestamp()
      from public.staff_role_grants g
      join public.staff_memberships m on m.id=g.membership_id
      where g.id=grant_row.id;
    result:=jsonb_build_object('outcome',p_input->>'state','doctorId',grant_row.doctor_id,
      'version',verification_version);
    perform ocais_private.phase7c_emit(hospital,actor_key,req,'ProfessionalVerified',result);
  elsif op in ('protected_propose','protected_decide') then
    if ctx->>'kind'<>'platform' or ctx->>'actorId' is distinct from actor_proof[4]::text then return null; end if;
    hospital:=(p_input->>'hospitalId')::uuid;
    normalized:=btrim(p_input->>'reason');
    if hospital is null or coalesce(length(normalized),0) not between 1 and 300 then return null; end if;
    perform 1 from public.hospitals h where h.id=hospital and h.deleted_at is null for share;
    if not found then return null; end if;
    if op='protected_decide' then
      if coalesce(p_input->>'decision','') not in ('approve','reject') then return null; end if;
      select * into protected from ocais_private.staff_protected_requests
      where id=(p_input->>'id')::uuid and hospital_id=hospital and state='proposed' for update;
      if not found or protected.version is distinct from (p_input->>'version')::integer
        or protected.created_at<=clock_timestamp()-interval '72 hours'
        or protected.maker_proof[1]=actor_proof[1] or protected.maker_proof[4]=actor_proof[4]
        or not ocais_private.branch_proof(protected.maker_proof,'staff_review') then return null; end if;
      protected_action:=protected.action;
    end if;
    if coalesce(protected_action,'') not in ('credential_reset','shared_suspend','admin_remove') then return null; end if;
    select * into target from public.staff_accounts a
    where a.id=case when op='protected_propose' then (p_input->>'targetStaffId')::uuid
      else protected.target_staff_id end
      and a.disabled_at is null and a.deleted_at is null for update;
    if not found or exists(select from ocais_private.branch_people b
        where b.staff_id=target.id and b.person=any(array[actor_proof[1],protected.maker_proof[1]]))
      or exists(select from ocais_private.verified_operators v
        where v.staff_id=target.id and v.person_id=any(array[actor_proof[1],protected.maker_proof[1]]))
      then return null; end if;
    perform 1 from auth.users u where u.id=target.auth_user_id for share;
    if not found then return null; end if;
    target_version:=ocais_private.phase7c_protected_target_version(target.id);
    if target_version is null then return null; end if;
    if protected_action='admin_remove' then
      select g.* into grant_row from public.staff_role_grants g
      join public.staff_memberships m on m.id=g.membership_id and m.hospital_id=g.hospital_id
      where g.id=case when op='protected_propose' then (p_input->>'grantId')::uuid
          else protected.target_grant_id end
        and g.role='admin' and g.revoked_at is null and g.approval_audit_id is not null
        and g.hospital_id=hospital and m.staff_id=target.id and m.revoked_at is null
        and m.approval_audit_id is not null for update of g,m;
      if not found then return null; end if;
    elsif hospital<>target.hospital_id or p_input->>'grantId' is not null
      or (protected_action='credential_reset' and target.pin_hash='reset_required_phase_7c') then return null;
    end if;
    if op='protected_propose' then
      if exists(select from ocais_private.staff_protected_requests r
        where r.target_staff_id=target.id and r.hospital_id=hospital and r.action=protected_action
          and r.target_grant_id is not distinct from grant_row.id and r.state='proposed'
          and r.target_version=target_version and r.created_at>clock_timestamp()-interval '72 hours'
          and ocais_private.branch_proof(r.maker_proof,'staff_review')) then return null; end if;
      insert into ocais_private.staff_protected_requests(
        hospital_id,target_staff_id,target_grant_id,action,reason,target_version,maker_proof,request_id
      ) values(hospital,target.id,grant_row.id,protected_action,normalized,target_version,actor_proof,req)
      returning * into protected;
      result:=jsonb_build_object('outcome','proposed','id',protected.id,'version',protected.version,'action',protected.action);
      perform ocais_private.phase7c_emit(hospital,actor_key,req,'ProtectedStaffProposed',result);
    else
      if protected.target_version is distinct from target_version then return null; end if;
      if p_input->>'decision'='approve' then
        if protected_action='admin_remove' then
          insert into public.audit_logs(hospital_id,user_id,role,action,entity_type,entity_id,request_id,metadata)
          values(hospital,actor_proof[4],'superadmin','staff_role_revoked','authentication',grant_row.id,req,
            jsonb_build_object('protectedRequestId',protected.id)) returning id into audit_id;
          update public.staff_role_grants set revoked_at=clock_timestamp(),revocation_audit_id=audit_id
          where id=grant_row.id;
        else
          if not ocais_private.invalidate_operator_sessions(target.id,'hospital',false) then
            raise exception 'Unable to fence staff credential';
          end if;
          if protected_action='credential_reset' then
            update public.staff_accounts
            set pin_hash='reset_required_phase_7c',disabled_at=clock_timestamp() where id=target.id;
          else
            update public.staff_identities set revoked_at=clock_timestamp()
            where staff_id=target.id and revoked_at is null;
            update public.staff_memberships set revoked_at=clock_timestamp()
            where staff_id=target.id and revoked_at is null;
            update public.staff_accounts set disabled_at=clock_timestamp() where id=target.id;
          end if;
        end if;
      end if;
      update ocais_private.staff_protected_requests
      set state=case when p_input->>'decision'='approve' then 'applied' else 'rejected' end,
        checker_proof=actor_proof,decision_reason=normalized,decision_request_id=req,
        version=version+1,decided_at=clock_timestamp()
      where id=protected.id returning * into protected;
      result:=jsonb_build_object('outcome',protected.state,'id',protected.id,
        'version',protected.version,'action',protected.action);
      perform ocais_private.phase7c_emit(hospital,actor_key,req,'ProtectedStaffDecided',result);
    end if;
  elsif op='identity_conflict_create' then
    if ctx->>'kind'<>'staff' or ctx->>'role'<>'admin'
      or (p_input->>'evidence') !~ '^[a-f0-9]{64}$' then return null; end if;
    insert into ocais_private.staff_identity_conflicts(
      hospital_id,claimed_email,existing_staff_id,evidence_hash,maker_text
    )
    select hospital,lower(btrim(p_input->>'email')),s.staff_id,p_input->>'evidence',actor_key
    from ocais_private.staff_profiles s where s.official_email=lower(btrim(p_input->>'email'))
    returning * into claim;
    if not found then return null; end if;
    result:=jsonb_build_object('outcome','restricted','conflict',claim.id);
    perform ocais_private.phase7c_emit(hospital,actor_key,req,'IdentityConflictRecorded',
      jsonb_build_object('conflict',claim.id));
  elsif op='identity_conflict_resolve' then
    if ctx->>'kind'<>'platform' or nullif(btrim(p_input->>'resolution'),'') is null then return null; end if;
    select * into claim from ocais_private.staff_identity_conflicts
    where id=(p_input->>'id')::uuid and state='open' for update;
    if not found or p_input->>'decision' not in ('resolved','rejected') then return null; end if;
    update ocais_private.staff_identity_conflicts
    set state=p_input->>'decision',checker_text=actor_key,resolution=btrim(p_input->>'resolution'),
      version=version+1,decided_at=clock_timestamp()
    where id=claim.id returning * into claim;
    result:=jsonb_build_object('outcome',claim.state,'id',claim.id,'version',claim.version);
    perform ocais_private.phase7c_emit(claim.hospital_id,actor_key,req,'IdentityConflictDecided',result);
  else
    return null;
  end if;
  if result is null then return null; end if;
  insert into ocais_private.staff_commands(actor_key,request_id,fingerprint,result)
  values(actor_key,req,digest,result);
  return result;
end $$;
revoke all on function public.phase7c_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.phase7c_command(text,jsonb) to service_role;

-- The trusted server verifies the prepared PIN policy and TOTP possession.
-- One transaction consumes the invitation, creates or reuses the identity and
-- applies exactly one independently approved role.
create function public.staff_enroll(p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  op text:=p_input->>'action';
  req uuid:=nullif(p_input->>'request','')::uuid;
  invite ocais_private.staff_invites;
  r ocais_private.staff_grant_requests;
  person ocais_private.branch_people;
  principal uuid;
  doctor uuid;
  audit_id uuid;
  applied jsonb;
  result jsonb;
begin
  if op not in ('prepare','challenge','finish','recover') or req is null then return null; end if;
  if op='recover' then
    select * into invite from ocais_private.staff_invites
    where enrollment_hash=p_input->>'enrollment' and state='consumed' for share;
    if found then
      return jsonb_build_object('account',invite.account_id,'hospital',invite.hospital_id);
    end if;
    return null;
  end if;
  if op='prepare' then
    select * into invite from ocais_private.staff_invites
    where invitation_hash=p_input->>'invitation' and state='issued' for update;
  else
    select * into invite from ocais_private.staff_invites
    where enrollment_hash=p_input->>'enrollment' and state='prepared' for update;
  end if;
  if not found or invite.expires_at is null or invite.expires_at<=clock_timestamp()
    then return null; end if;
  select * into r from ocais_private.staff_grant_requests
  where id=invite.request_id and hospital_id=invite.hospital_id and state='approved' for update;
  select * into person from ocais_private.branch_people
  where branch_people.person=r.person_id and revoked_at is null for update;
  if r.id is null or person.person is null
    or not ocais_private.branch_complete((select profile from ocais_private.branch_revisions
      where branch=r.hospital_id order by revision desc limit 1)) then return null; end if;
  if op='prepare' then
    if (p_input->>'invitation') !~ '^[a-f0-9]{64}$'
      or (p_input->>'enrollment') !~ '^[a-f0-9]{64}$'
      or (p_input->>'factor')::uuid is null
      or p_input->>'pin' not like 'scrypt$%'
      or nullif(p_input->>'envelope','') is null then return null; end if;
    update ocais_private.staff_invites
    set state='prepared',invitation_hash=null,enrollment_hash=p_input->>'enrollment',
      factor_id=(p_input->>'factor')::uuid,encrypted_secret=p_input->>'envelope',
      pin_digest=p_input->>'pin',expires_at=least(expires_at,clock_timestamp()+interval '5 minutes'),
      enrollment_request=req
    where request_id=invite.request_id returning * into invite;
    return jsonb_build_object('prepared',true,'request',invite.request_id);
  elsif op='challenge' then
    return jsonb_build_object('account',invite.account_id,'factor',invite.factor_id,
      'envelope',invite.encrypted_secret,'request',invite.request_id);
  end if;
  principal:=public.lookup_reserved_principal(invite.account_id,'hospital');
  if principal is null or principal is distinct from (p_input->>'principal')::uuid
    or (p_input->>'factor')::uuid is distinct from invite.factor_id
    or nullif(p_input->>'step','') is null
    or abs((p_input->>'step')::bigint-floor(extract(epoch from clock_timestamp())/30))>1
    or person.staff_id is not null
    or exists(select from public.staff_accounts where lower(email)=person.email) then return null; end if;
  if r.role='doctor' then
    doctor:=gen_random_uuid();
    insert into public.doctors(
      id,hospital_id,full_name,specialization,qualifications,experience_years,cabin_number
    ) values(
      doctor,invite.hospital_id,person.full_name,r.employment->>'primarySpecialty',
      r.employment->>'qualifications',coalesce((r.employment->>'experienceYears')::integer,0),'UNASSIGNED'
    );
    update ocais_private.staff_grant_requests set doctor_id=doctor where id=r.id;
  end if;
  insert into public.staff_accounts(
    id,hospital_id,doctor_id,role,auth_user_id,full_name,email,pin_hash
  ) values(
    invite.account_id,invite.hospital_id,doctor,r.role,principal,person.full_name,
    person.email,invite.pin_digest
  );
  insert into public.auth_factors(id,portal,account_id,encrypted_secret,last_step)
  values(invite.factor_id,'hospital',invite.account_id,invite.encrypted_secret,(p_input->>'step')::bigint);
  insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id,request_id)
  values(gen_random_uuid(),invite.hospital_id,r.checker_id,r.checker_role,
    'staff_identity_verified','authentication',invite.account_id,req) returning id into audit_id;
  insert into public.staff_identities(staff_id,verified_audit_id)
  values(invite.account_id,audit_id);
  insert into ocais_private.staff_profiles(
    staff_id,full_name,official_email,mobile,alternate_contact,photo_ref,
    preferred_language,theme,updated_by
  ) values(
    invite.account_id,person.full_name,person.email,
    nullif(p_input->'profile'->>'mobile',''),nullif(p_input->'profile'->>'alternateContact',''),
    nullif(p_input->'profile'->>'photoReference',''),p_input->'profile'->>'preferredLanguage',
    p_input->'profile'->>'theme','enrollment:'||req
  );
  update ocais_private.branch_people set staff_id=invite.account_id
  where branch_people.person=person.person;
  insert into ocais_private.verified_operators(staff_id,person_id,ready_at)
  values(invite.account_id,person.person,clock_timestamp());
  applied:=ocais_private.phase7c_apply_grant(r.id,req);
  if applied is null then raise exception 'Staff grant could not be applied'; end if;
  update ocais_private.staff_invites
  set state='consumed',consumed_at=clock_timestamp(),
    encrypted_secret=null,pin_digest=null
  where request_id=invite.request_id;
  result:=jsonb_build_object('account',invite.account_id,'hospital',invite.hospital_id,
    'grant',applied->>'grantId');
  return result;
end $$;
revoke all on function public.staff_enroll(jsonb) from public,anon,authenticated;
grant execute on function public.staff_enroll(jsonb) to service_role;

-- A doctor grant cannot authorize work until independent professional verification.
create or replace function ocais_private.staff_scope(p_staff uuid,p_grant uuid)
returns table(identity jsonb,versions uuid[]) language sql stable security definer set search_path='' as $$
  select s.identity,s.versions
  from ocais_private.verified_staff_scope(p_staff,p_grant) s
  left join ocais_private.branch_cases b on b.id=(s.identity->>'hospitalId')::uuid
  where (b.id is null or b.stage='active' or (b.stage='setup' and s.identity->>'role'='admin'))
    and (s.identity->>'role'<>'doctor' or exists(
      select from ocais_private.staff_professional_verifications v
      where v.doctor_id=(s.identity->>'doctorId')::uuid
        and v.hospital_id=(s.identity->>'hospitalId')::uuid
        and v.state='verified'
        and v.version=(select max(v2.version) from ocais_private.staff_professional_verifications v2
          where v2.doctor_id=v.doctor_id and v2.hospital_id=v.hospital_id)
    ))
$$;
revoke all on function ocais_private.staff_scope(uuid,uuid) from public,anon,authenticated,service_role;

create function public.phase7c_read_doctor_profile(p_doctor_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'doctorId',v.doctor_id,'title',v.professional->>'professionalTitle',
    'primarySpecialty',v.professional->>'primarySpecialty',
    'qualifications',v.professional->>'qualifications',
    'registrationNumber',v.professional->>'registrationNumber',
    'registrationAuthority',v.professional->>'registrationAuthority',
    'experienceYears',v.professional->'experienceYears',
    'languages',v.professional->'languages',
    'additionalSpecialties',coalesce(v.professional->'additionalSpecialties','[]'::jsonb),
    'institution',v.professional->>'institution','qualificationYear',v.professional->>'qualificationYear',
    'registrationIssueDate',v.professional->>'registrationIssueDate',
    'registrationExpiryDate',v.professional->>'registrationExpiryDate',
    'biography',v.professional->>'biography','certifications',coalesce(v.professional->'certifications','[]'::jsonb))
  from ocais_private.staff_professional_verifications v
  join public.doctors d on d.id=v.doctor_id and d.hospital_id=v.hospital_id and d.deleted_at is null
  where v.doctor_id=p_doctor_id and v.state='verified'
    and ocais_private.branch_live(v.hospital_id)
    and v.version=(select max(v2.version) from ocais_private.staff_professional_verifications v2
      where v2.doctor_id=v.doctor_id and v2.hospital_id=v.hospital_id)
$$;
revoke all on function public.phase7c_read_doctor_profile(uuid) from public,anon,authenticated;
grant execute on function public.phase7c_read_doctor_profile(uuid) to service_role;
