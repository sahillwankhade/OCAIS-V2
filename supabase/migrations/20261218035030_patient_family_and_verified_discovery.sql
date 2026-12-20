-- Phase 7D. Keep explicit responses and sensitive attributes off legacy projections.
create table ocais_private.patient_profiles (
  patient_id uuid primary key references public.patients(id),
  gender_response text not null check (gender_response in ('MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY')),
  privacy_version text not null,
  acknowledged_at timestamptz not null default clock_timestamp(),
  optional jsonb not null default '{}',
  preferences jsonb not null default '{}',
  minor_review_required boolean not null default false,
  version integer not null default 1
);
create table ocais_private.patient_family (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.patients(id),
  full_name text not null,
  relationship public.relationship_type not null,
  age integer not null check (age between 0 and 125),
  gender_response text not null check (gender_response in ('MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY')),
  contact jsonb not null default '{}',
  beneficiary uuid references public.patients(id),
  version integer not null default 1,
  revoked_at timestamptz,
  check (beneficiary is distinct from owner)
);
create unique index patient_family_linked on ocais_private.patient_family(owner,beneficiary)
  where revoked_at is null and beneficiary is not null;
create table ocais_private.patient_reported_medical (
  patient_id uuid primary key references public.patients(id),
  content jsonb not null,
  updated_at timestamptz not null default clock_timestamp()
);
create table ocais_private.patient_guardian_evidence (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references ocais_private.patient_family(id),
  owner uuid not null references public.patients(id),
  beneficiary uuid not null references public.patients(id),
  verifier uuid not null references public.platform_operators(id),
  purpose text not null default 'booking' check (purpose in ('booking','medical')),
  evidence_hash text not null check (evidence_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create table ocais_private.patient_family_reports (
  family_id uuid primary key references ocais_private.patient_family(id),
  content jsonb not null,
  updated_at timestamptz not null default clock_timestamp()
);
create table ocais_private.patient_purpose_consent (
  id uuid primary key default gen_random_uuid(),
  beneficiary uuid not null references public.patients(id),
  purpose text not null check (purpose in ('booking','medical')),
  digest text unique not null check (digest ~ '^[a-f0-9]{64}$'),
  delegate uuid references public.patients(id),
  approved_at timestamptz,
  family_id uuid references ocais_private.patient_family(id),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check ((delegate is null)=(family_id is null)),
  check (delegate is distinct from beneficiary),
  check (approved_at is null or delegate is not null)
);
create index patient_purpose_consent_parties on ocais_private.patient_purpose_consent(beneficiary,delegate);
create table ocais_private.patient_favourites (
  patient_id uuid not null references public.patients(id),
  doctor_id uuid not null references public.doctors(id),
  primary key (patient_id,doctor_id)
);
create table ocais_private.patient_cards (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id),
  hospital_id uuid not null references public.hospitals(id),
  digest text unique not null check (digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  consumed_at timestamptz,
  consumed_by uuid references public.staff_accounts(id)
);
create index patient_cards_owner on ocais_private.patient_cards(patient_id,expires_at);
create table ocais_private.patient_commands (
  patient_id uuid not null references public.patients(id),
  request_id uuid not null,
  action text not null,
  fingerprint bytea not null,
  receipt jsonb not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(patient_id,request_id)
);

do $$
declare name text;
begin
  foreach name in array array['patient_profiles','patient_family','patient_reported_medical',
    'patient_guardian_evidence','patient_family_reports','patient_purpose_consent','patient_favourites','patient_cards','patient_commands']
  loop
    execute format('alter table ocais_private.%I enable row level security',name);
    execute format('revoke all on ocais_private.%I from public,anon,authenticated,service_role',name);
  end loop;
end $$;

-- New registration keeps the provider identity, canonical phone and PRN allocation in the existing flow.
create function public.phase7d_complete_registration(
  p_pending_hash text,p_session_hash text,p_encrypted_state text,p_access_expires timestamptz,
  p_full_name text,p_age integer,p_gender_response text,p_acknowledged boolean
) returns timestamptz language plpgsql security definer set search_path='' as $$
declare
  subject uuid;
  patient uuid;
  expires timestamptz;
begin
  if p_acknowledged is distinct from true or
    coalesce(p_gender_response,'') not in ('MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY') then return null; end if;
  select auth_user_id into subject from public.auth_patient_pending where token_hash=p_pending_hash;
  if subject is null then return null; end if;
  perform ocais_private.lock_patient_recovery_subject(subject);
  if exists(select 1 from public.patients where user_id=subject) then return null; end if;
  expires:=ocais_private.complete_patient_onboarding(p_pending_hash,p_session_hash,p_encrypted_state,
    p_access_expires,p_full_name,p_age,
    (case when p_gender_response='PREFER_NOT_TO_SAY' then 'OTHER' else p_gender_response end)::public.gender_type);
  if expires is null then return null; end if;
  update public.patients set privacy_notice_version='patient-7d-v1',privacy_accepted_at=clock_timestamp()
    where user_id=subject and deleted_at is null returning id into strict patient;
  insert into ocais_private.patient_profiles(patient_id,gender_response,privacy_version,minor_review_required)
  values(patient,p_gender_response,'patient-7d-v1',p_age<18);
  return expires;
end $$;

-- Existing sign-in retains the legacy signature while registration requires explicit responses.
create or replace function public.complete_patient_onboarding(
  p_pending_hash text,p_session_hash text,p_encrypted_state text,p_access_expires timestamptz,
  p_full_name text default null,p_age integer default null,p_gender public.gender_type default null
) returns timestamptz language plpgsql security definer set search_path='' as $$
begin
  if num_nonnulls(p_full_name,p_age,p_gender)<>0 then return null; end if;
  perform ocais_private.lock_patient_recovery_subject(
    (select auth_user_id from public.auth_patient_pending where token_hash=p_pending_hash));
  return ocais_private.complete_patient_onboarding(p_pending_hash,p_session_hash,p_encrypted_state,p_access_expires);
end $$;

create function ocais_private.phase7d_patient_owner(p_actor text,p_lock boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  s public.app_sessions;
  subject uuid;
begin
  if p_actor is null or p_actor !~ '^[a-f0-9]{64}$' then return null; end if;
  if p_lock then
    select n.user_id into subject from public.app_sessions a join auth.sessions n on n.id=a.auth_session_id
      where a.token_hash=p_actor and a.portal='patient';
    if subject is null then return null; end if;
    perform ocais_private.lock_patient_recovery_subject(subject);
    select * into s from public.app_sessions where token_hash=p_actor and portal='patient'
      and expires_at>clock_timestamp() for share;
  else
    select * into s from public.app_sessions where token_hash=p_actor and portal='patient'
      and expires_at>clock_timestamp();
  end if;
  if not found then return null; end if;
  return (ocais_private.portal_session_identity(s)->>'patientId')::uuid;
end $$;

-- Only short, purpose-specific input objects are accepted. Null means the field was not reported.
create function ocais_private.phase7d_fields(value jsonb,allowed text[])
returns boolean language sql immutable set search_path='' as $$
  select case when jsonb_typeof(value)='object' then not exists(
    select from jsonb_each(value) e where not e.key=any(allowed)
      or jsonb_typeof(e.value) not in ('string','null')
      or length(e.value #>> '{}')>1000
  ) else false end
$$;

create function ocais_private.phase7d_adult(p_patient uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select from public.patients p
    join ocais_private.patient_profiles profile on profile.patient_id=p.id
    where p.id=p_patient and p.deleted_at is null and p.user_id is not null and p.age>=18
      and not profile.minor_review_required)
$$;

create function ocais_private.phase7d_guardian_allowed(p_owner uuid,p_family uuid,p_purpose text)
returns boolean language sql stable set search_path='' as $$
  select exists(select from ocais_private.patient_family f
    join public.patients p on p.id=f.beneficiary and p.deleted_at is null
    where f.id=p_family and f.owner=p_owner and f.revoked_at is null and p.age<18
      and 1=(select count(*) from ocais_private.patient_guardian_evidence e
        join public.platform_operators o on o.id=e.verifier and o.disabled_at is null
        join ocais_private.verified_operators v on v.operator_id=o.id and v.revoked_at is null and v.ready_at<=now()
        where e.family_id=f.id and e.owner=p_owner and e.beneficiary=f.beneficiary and e.purpose=p_purpose
          and e.revoked_at is null and e.expires_at>now())
      and not exists(select from ocais_private.patient_guardian_evidence e
        where e.beneficiary=f.beneficiary and e.owner<>p_owner
          and e.revoked_at is null and e.expires_at>now()))
$$;

create function ocais_private.phase7d_booking_allowed(p_owner uuid,p_family uuid)
returns boolean language sql stable set search_path='' as $$
  select ocais_private.phase7d_guardian_allowed(p_owner,p_family,'booking') or exists (
    select from ocais_private.patient_family f
    join ocais_private.patient_purpose_consent c on c.family_id=f.id and c.beneficiary=f.beneficiary
      and c.delegate=p_owner and c.purpose='booking' and c.approved_at is not null
      and c.revoked_at is null and c.expires_at>now()
    where f.id=p_family and f.owner=p_owner and f.revoked_at is null and ocais_private.phase7d_adult(f.beneficiary))
$$;

create function ocais_private.phase7d_hospitals()
returns table (id uuid,name text,city text,state text,pincode text,address text,coordinates text)
language sql stable set search_path='' as $$
  select h.id,r.profile->>'name',r.profile->>'city',r.profile->>'state',
    r.profile->>'pin',r.profile->>'address',nullif(r.profile->>'coordinates','')
  from public.hospitals h join ocais_private.branch_cases b on b.id=h.id
  join ocais_private.branch_revisions r on r.branch=b.id and r.revision=b.approved_revision
  where h.deleted_at is null and b.stage='active' and b.status='verified'
$$;

create function ocais_private.phase7d_doctors()
returns table (id uuid,hospital_id uuid,assignment_id uuid,name text,specialty text,experience integer,languages jsonb,title text)
language sql stable set search_path='' as $$
  select distinct on (d.id) d.id,d.hospital_id,a.id,d.full_name,
    v.professional->>'primarySpecialty',(v.professional->>'experienceYears')::integer,
    v.professional->'languages',v.professional->>'professionalTitle'
  from public.doctors d
  join ocais_private.phase7d_hospitals() h on h.id=d.hospital_id
  join public.staff_role_grants g on g.hospital_id=h.id and g.doctor_id=d.id and g.role='doctor'
    and g.revoked_at is null and g.approval_audit_id is not null
  join public.staff_memberships m on m.id=g.membership_id and m.hospital_id=h.id
    and m.revoked_at is null and m.approval_audit_id is not null
  join public.staff_identities i on i.staff_id=m.staff_id and i.revoked_at is null
  join public.staff_accounts s on s.id=i.staff_id and s.disabled_at is null and s.deleted_at is null
  join ocais_private.staff_assignments a on a.grant_id=g.id and a.hospital_id=h.id and a.active
  cross join lateral (
    select v.state,v.professional from ocais_private.staff_professional_verifications v
    where v.doctor_id=d.id and v.hospital_id=h.id and v.staff_id=m.staff_id
    order by v.version desc limit 1
  ) v
  where d.deleted_at is null and v.state='verified'
    and (nullif(v.professional->>'registrationExpiryDate','') is null
      or (v.professional->>'registrationExpiryDate')::date>=current_date)
    and jsonb_typeof(v.professional->'experienceYears')='number'
    and case when jsonb_typeof(v.professional->'languages')='array'
      then jsonb_array_length(v.professional->'languages')>0 else false end
  order by d.id,a.created_at,a.id
$$;

create function ocais_private.phase7d_availability(p_assignment uuid,p_date date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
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
  select * into assignment from ocais_private.staff_assignments where id=p_assignment and active;
  if not found then return null; end if;
  select * into membership from public.staff_memberships where id=assignment.membership_id and revoked_at is null;
  if not found then return null; end if;
  select * into hospital from public.hospitals where id=assignment.hospital_id and deleted_at is null;
  if hospital.id is null or not ocais_private.branch_live(hospital.id) then return null; end if;
  select * into policy from ocais_private.staff_policy_versions
  where hospital_id=hospital.id and superseded_at is null
    and (assignment_id=assignment.id or assignment_id is null)
  order by assignment_id nulls last limit 1;
  if not found then return null; end if;
  local_now:=clock_timestamp() at time zone hospital.timezone;
  target_day:=coalesce(p_date,local_now::date);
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

-- Preserve the existing hospital contract while sharing the authoritative calculation.
create or replace function public.phase7c_availability(p_actor text,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  ctx jsonb:=ocais_private.phase7c_context(p_actor,false);
  target uuid:=(p_input->>'assignmentId')::uuid;
begin
  if ctx is null or ctx->>'kind'<>'staff' or not exists(
    select from ocais_private.staff_assignments a
    join public.staff_memberships m on m.id=a.membership_id and m.revoked_at is null
    where a.id=target and a.hospital_id=(ctx->>'hospitalId')::uuid and a.active
      and (ctx->>'role'='admin' or (ctx->>'role'=a.role::text and ctx->>'actorId'=m.staff_id::text))
  ) then return null; end if;
  return ocais_private.phase7d_availability(target,nullif(p_input->>'date','')::date);
end $$;
revoke all on function ocais_private.phase7d_availability(uuid,date) from public,anon,authenticated,service_role;

create function public.phase7d_patient(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare
  owner_id uuid;
  op text:=p_input->>'action';
  req uuid;
  reference uuid;
  version_value integer;
  prior ocais_private.patient_commands;
  fingerprint bytea;
  profile ocais_private.patient_profiles;
  person public.patients;
  member ocais_private.patient_family;
  consent ocais_private.patient_purpose_consent;
  card ocais_private.patient_cards;
  purpose_value text:=p_input->>'purpose';
  result jsonb;
  attrs jsonb;
  medical jsonb;
  gender_value text:=p_input->>'genderResponse';
  secret_digest text:=p_input->>'digest';
  age_value integer;
  name_value text:=btrim(p_input->>'fullName');
begin
  if jsonb_typeof(p_input) is distinct from 'object' or op is null then return null; end if;
  owner_id:=ocais_private.phase7d_patient_owner(p_actor,op not in ('read','directory'));
  if owner_id is null then return null; end if;
  select * into person from public.patients where id=owner_id and deleted_at is null;
  if not found then return null; end if;

  if op='directory' then
    return jsonb_build_object('asOf',clock_timestamp(),
      'hospitals',coalesce((select jsonb_agg(to_jsonb(h) order by h.name,h.id)
        from ocais_private.phase7d_hospitals() h),'[]'::jsonb),
      'doctors',coalesce((select jsonb_agg((to_jsonb(d)-'assignment_id') ||
        jsonb_build_object('availability',case
          when a.value is null then 'unknown'
          when (a.value #>> '{allowed,booking}')::boolean then 'available'
          else 'unavailable' end) order by d.name,d.id)
        from ocais_private.phase7d_doctors() d
        cross join lateral (select ocais_private.phase7d_availability(d.assignment_id,null) as value) a
        ),'[]'::jsonb));
  elsif op='read' then
    select * into profile from ocais_private.patient_profiles p where p.patient_id=owner_id;
    if p_input->>'view'='preferences_only' then
      return jsonb_build_object('preferences',coalesce(profile.preferences,'{}'::jsonb));
    end if;
    return jsonb_build_object(
      'profile',jsonb_build_object('fullName',person.full_name,'age',person.age,'verifiedMobile',person.phone,
        'prn',person.prn,'genderResponse',profile.gender_response,'privacyVersion',profile.privacy_version,
        'version',coalesce(profile.version,0),'optional',coalesce(profile.optional,
          jsonb_strip_nulls(jsonb_build_object('email',person.email,'address',person.address,
            'emergencyContact',person.emergency_contact))),
        'preferences',coalesce(profile.preferences,'{}'::jsonb),
        'medical',case when p_input->>'view'='profile' then
          coalesce((select content from ocais_private.patient_reported_medical where patient_id=owner_id),'{}'::jsonb)
        else '{}'::jsonb end),
      'family',coalesce((select jsonb_agg(x order by x->>'fullName') from (
        select jsonb_build_object('id',f.id,'fullName',f.full_name,'relationship',f.relationship,'age',f.age,
          'genderResponse',f.gender_response,'version',f.version,'contact',f.contact,
          'linked',f.beneficiary is not null,'bookingAllowed',ocais_private.phase7d_booking_allowed(owner_id,f.id),
          'medicalEditable',p_input->>'view'='family' and ocais_private.phase7d_guardian_allowed(owner_id,f.id,'medical'),
          'medical',case
            when p_input->>'view'='family' and ocais_private.phase7d_guardian_allowed(owner_id,f.id,'medical')
              then coalesce((select content from ocais_private.patient_family_reports where family_id=f.id),'{}'::jsonb)
            when p_input->>'view'='family' and exists(
            select from ocais_private.patient_purpose_consent c
            where c.family_id=f.id and c.beneficiary=f.beneficiary and c.delegate=owner_id
              and ocais_private.phase7d_adult(c.beneficiary)
              and c.purpose='medical' and c.approved_at is not null and c.revoked_at is null and c.expires_at>clock_timestamp()
          ) then coalesce((select content from ocais_private.patient_reported_medical where patient_id=f.beneficiary),'{}'::jsonb)
          end) x
        from ocais_private.patient_family f where f.owner=owner_id and f.revoked_at is null
        union all
        select jsonb_build_object('id',f.id,'fullName',f.full_name,'relationship',f.relationship,'age',f.age,
          'version',0,'genderResponse',null,'bookingAllowed',false,'legacy',true)
        from public.family_members f where f.primary_patient_id=owner_id and f.deleted_at is null
      ) family_rows),'[]'::jsonb),
      'consents',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,
        'accepted',c.delegate is not null,'approved',c.approved_at is not null,
        'delegateName',(select p.full_name from public.patients p where p.id=c.delegate and p.deleted_at is null),
        'expiresAt',c.expires_at,'purpose',c.purpose) order by c.expires_at desc)
        from ocais_private.patient_purpose_consent c where c.beneficiary=owner_id
          and c.revoked_at is null and c.expires_at>clock_timestamp()),'[]'::jsonb),
      'favourites',coalesce((select jsonb_agg(f.doctor_id order by f.doctor_id)
        from ocais_private.patient_favourites f where f.patient_id=owner_id),'[]'::jsonb),
      'card', (select jsonb_build_object('id',c.id,'hospitalId',c.hospital_id,'expiresAt',c.expires_at)
        from ocais_private.patient_cards c where c.patient_id=owner_id and c.expires_at>clock_timestamp()
          and c.revoked_at is null and c.consumed_at is null order by c.expires_at desc limit 1));
  end if;

  req:=(p_input->>'request')::uuid;
  if req is null then return null; end if;
  fingerprint:=extensions.digest(p_input::text,'sha256');
  select * into prior from ocais_private.patient_commands c where c.patient_id=owner_id and c.request_id=req;
  if found then
    if prior.fingerprint=fingerprint then return prior.receipt; end if;
    return null;
  end if;

  if op='profile_save' then
    age_value:=(p_input->>'age')::integer;
    version_value:=(p_input->>'version')::integer;
    attrs:=coalesce(p_input->'optional','{}'::jsonb);
    medical:=coalesce(p_input->'medical','{}'::jsonb);
    if coalesce(length(name_value),0) not between 2 and 100 or age_value is null or age_value not between 0 and 125
      or coalesce(gender_value,'') not in ('MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY')
      or not ocais_private.phase7d_fields(attrs,array['dob','email','alternateContact','address','emergencyContact','language'])
      or not ocais_private.phase7d_fields(medical,array['bloodGroup','allergies','conditions','medicines',
        'surgeries','history','height','weight','assistance']) then return null; end if;
    if attrs->>'dob' is not null and (attrs->>'dob')::date>current_date then return null; end if;
    if attrs->>'language' is not null and attrs->>'language' not in ('en','hi','mr') then return null; end if;
    select * into profile from ocais_private.patient_profiles p where p.patient_id=owner_id;
    if (profile.privacy_version is distinct from 'patient-7d-v1' and p_input->'acknowledged' is distinct from 'true'::jsonb)
      or coalesce(profile.version,0) is distinct from version_value then return null; end if;
    update public.patients
    set full_name=name_value,age=age_value,
      gender=(case when gender_value='PREFER_NOT_TO_SAY' then 'OTHER' else gender_value end)::public.gender_type,
      privacy_notice_version='patient-7d-v1',
      privacy_accepted_at=case when person.privacy_notice_version='patient-7d-v1'
        then person.privacy_accepted_at else clock_timestamp() end
    where id=owner_id;
    insert into ocais_private.patient_profiles(patient_id,gender_response,privacy_version,optional,minor_review_required)
      values(owner_id,gender_value,'patient-7d-v1',attrs,age_value<18 or person.age<18)
    on conflict(patient_id) do update set gender_response=excluded.gender_response,optional=excluded.optional,
      privacy_version=excluded.privacy_version,version=patient_profiles.version+1,
      minor_review_required=patient_profiles.minor_review_required or excluded.minor_review_required;
    if medical='{}'::jsonb then
      delete from ocais_private.patient_reported_medical where patient_id=owner_id;
    else
      insert into ocais_private.patient_reported_medical(patient_id,content) values(owner_id,medical)
      on conflict(patient_id) do update set content=excluded.content,updated_at=clock_timestamp();
    end if;
    result:=jsonb_build_object('saved',true,'version',version_value+1);
  elsif op='preferences_save' then
    attrs:=p_input->'values';
    if jsonb_typeof(attrs) is distinct from 'object'
      or attrs->>'locale' is null or attrs->>'locale' not in ('en','hi','mr')
      or coalesce(attrs->>'scale','') not in ('100','125','150')
      or jsonb_typeof(attrs->'senior') is distinct from 'boolean'
      or jsonb_typeof(attrs->'low') is distinct from 'boolean' then return null; end if;
    update ocais_private.patient_profiles p set preferences=jsonb_build_object(
      'locale',attrs->'locale','scale',(attrs->>'scale')::integer,'senior',attrs->'senior','low',attrs->'low')
    where p.patient_id=owner_id;
    if not found then return null; end if;
    result:='{"saved":true}';
  elsif op='family_save' then
    reference:=(p_input->>'id')::uuid;
    version_value:=(p_input->>'version')::integer;
    age_value:=(p_input->>'age')::integer;
    attrs:=coalesce(p_input->'contact','{}'::jsonb);
    if coalesce(length(name_value),0) not between 2 and 100 or age_value is null or age_value not between 0 and 125
      or coalesce(gender_value,'') not in ('MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY')
      or p_input->>'relationship' is null
      or not ocais_private.phase7d_fields(attrs,array['email','phone','emergencyContact']) then return null; end if;
    if reference is null and version_value=0 then
      insert into ocais_private.patient_family(owner,full_name,relationship,age,gender_response,contact)
      values(owner_id,name_value,(p_input->>'relationship')::public.relationship_type,age_value,gender_value,attrs)
      returning * into member;
    else
      update ocais_private.patient_family f set full_name=name_value,
        relationship=(p_input->>'relationship')::public.relationship_type,age=age_value,
        gender_response=gender_value,contact=attrs,version=f.version+1
      where f.id=reference and f.owner=owner_id and f.version=version_value and f.revoked_at is null
        and f.beneficiary is null returning * into member;
    end if;
    if member.id is null then return null; end if;
    result:=jsonb_build_object('id',member.id,'version',member.version);
  elsif op='family_medical_save' then
    reference:=(p_input->>'id')::uuid;
    medical:=p_input->'medical';
    if not ocais_private.phase7d_guardian_allowed(owner_id,reference,'medical') or medical is null
      or not ocais_private.phase7d_fields(medical,array['bloodGroup','allergies','conditions','medicines',
        'surgeries','history','height','weight','assistance']) then return null; end if;
    update ocais_private.patient_family f set version=f.version+1
      where f.id=reference and f.owner=owner_id and f.version=(p_input->>'version')::integer
        and f.revoked_at is null returning * into member;
    if not found then return null; end if;
    insert into ocais_private.patient_family_reports(family_id,content) values(member.id,medical)
      on conflict(family_id) do update set content=excluded.content,updated_at=clock_timestamp();
    result:=jsonb_build_object('id',member.id,'version',member.version);
  elsif op='family_revoke' then
    reference:=(p_input->>'id')::uuid;
    update ocais_private.patient_family f set revoked_at=clock_timestamp(),version=f.version+1
      where f.id=reference and f.owner=owner_id and f.version=(p_input->>'version')::integer
        and f.revoked_at is null returning * into member;
    if not found then return null; end if;
    update ocais_private.patient_purpose_consent set revoked_at=clock_timestamp()
      where family_id=reference and delegate=owner_id and revoked_at is null;
    result:='{"revoked":true}';
  elsif op='consent_issue' then
    if not ocais_private.phase7d_adult(owner_id) or coalesce(purpose_value,'') not in ('booking','medical')
      or not coalesce(secret_digest ~ '^[a-f0-9]{64}$',false)
      or not exists(select from ocais_private.patient_profiles p where p.patient_id=owner_id) then return null; end if;
    insert into ocais_private.patient_purpose_consent(beneficiary,purpose,digest,expires_at)
      values(owner_id,purpose_value,secret_digest,clock_timestamp()+interval '15 minutes') returning * into consent;
    result:=jsonb_build_object('id',consent.id,'expiresAt',consent.expires_at);
  elsif op='consent_accept' then
    select * into member from ocais_private.patient_family f where f.id=(p_input->>'id')::uuid
      and f.owner=owner_id and f.version=(p_input->>'version')::integer and f.revoked_at is null
      for update;
    if not found or member.age<18 then return null; end if;
    update ocais_private.patient_purpose_consent c
      set delegate=owner_id,family_id=member.id
    where c.digest=secret_digest and c.purpose=purpose_value and c.beneficiary<>owner_id
      and (member.beneficiary is null or member.beneficiary=c.beneficiary)
      and c.delegate is null and c.revoked_at is null
      and c.expires_at>clock_timestamp() and ocais_private.phase7d_adult(c.beneficiary)
    returning * into consent;
    if not found then return null; end if;
    update ocais_private.patient_family f set beneficiary=consent.beneficiary,version=f.version+1 where f.id=member.id;
    result:=jsonb_build_object('id',member.id,'version',member.version+1);
  elsif op='consent_approve' then
    if not ocais_private.phase7d_adult(owner_id) then return null; end if;
    update ocais_private.patient_purpose_consent c
      set approved_at=clock_timestamp(),expires_at=clock_timestamp()+interval '30 days'
    where c.id=(p_input->>'id')::uuid and c.beneficiary=owner_id and c.approved_at is null
      and c.delegate is not null and c.revoked_at is null and c.expires_at>clock_timestamp()
      and exists(select from ocais_private.patient_family f where f.id=c.family_id and f.owner=c.delegate
        and f.beneficiary=owner_id and f.revoked_at is null);
    if not found then return null; end if;
    result:='{"approved":true}';
  elsif op='consent_revoke' then
    update ocais_private.patient_purpose_consent c set revoked_at=clock_timestamp()
      where c.id=(p_input->>'id')::uuid and c.beneficiary=owner_id and c.revoked_at is null;
    if not found then return null; end if;
    result:='{"revoked":true}';
  elsif op='favourite_set' then
    reference:=(p_input->>'id')::uuid;
    if p_input->'saved'='true'::jsonb then
      if not exists(select from ocais_private.phase7d_doctors() d where d.id=reference) then return null; end if;
      insert into ocais_private.patient_favourites values(owner_id,reference) on conflict do nothing;
    elsif p_input->'saved'='false'::jsonb and reference is not null then
      delete from ocais_private.patient_favourites f where f.patient_id=owner_id and f.doctor_id=reference;
    else return null;
    end if;
    result:=jsonb_build_object('saved',p_input->'saved');
  elsif op='card_issue' then
    reference:=(p_input->>'hospitalId')::uuid;
    if not coalesce(secret_digest ~ '^[a-f0-9]{64}$',false)
      or not exists(select from ocais_private.phase7d_hospitals() h where h.id=reference)
      or not exists(select from ocais_private.patient_profiles p where p.patient_id=owner_id) then return null; end if;
    update ocais_private.patient_cards set revoked_at=clock_timestamp()
      where patient_id=owner_id and revoked_at is null and consumed_at is null;
    insert into ocais_private.patient_cards(patient_id,hospital_id,digest,expires_at)
      values(owner_id,reference,secret_digest,clock_timestamp()+interval '15 minutes') returning * into card;
    result:=jsonb_build_object('id',card.id,'expiresAt',card.expires_at);
  elsif op='card_revoke' then
    update ocais_private.patient_cards set revoked_at=clock_timestamp() where id=(p_input->>'id')::uuid
      and patient_id=owner_id and revoked_at is null and consumed_at is null;
    if not found then return null; end if;
    result:='{"revoked":true}';
  else return null;
  end if;
  insert into ocais_private.patient_commands(patient_id,request_id,action,fingerprint,receipt)
    values(owner_id,req,op,fingerprint,result);
  return result;
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
  or numeric_value_out_of_range or unique_violation then return null;
end $$;

create function public.phase7d_resolve_card(p_actor text,p_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  ctx jsonb;
  patient_name text;
  consumed timestamptz;
begin
  if not coalesce(p_digest ~ '^[a-f0-9]{64}$',false) then return null; end if;
  perform ocais_private.lock_administrator_guard();
  perform 1 from public.app_sessions s join auth.sessions n on n.id=s.auth_session_id
    where s.token_hash=p_actor and s.portal='hospital' for share of s,n;
  if not found then return null; end if;
  ctx:=ocais_private.phase7c_context(p_actor,false);
  if ctx is null or ctx->>'role' not in ('admin','receptionist') or ctx->>'kind'<>'staff'
    or not exists(select from ocais_private.phase7d_hospitals() h where h.id=(ctx->>'hospitalId')::uuid)
    then return null; end if;
  update ocais_private.patient_cards c
    set consumed_at=clock_timestamp(),consumed_by=(ctx->>'actorId')::uuid
  from public.patients p
  where c.patient_id=p.id and p.deleted_at is null and c.hospital_id=(ctx->>'hospitalId')::uuid
    and c.digest=p_digest and c.expires_at>clock_timestamp()
    and c.revoked_at is null and c.consumed_at is null
  returning c.consumed_at,p.full_name into consumed,patient_name;
  if not found then return null; end if;
  return jsonb_build_object('displayName',patient_name,'verifiedAt',consumed);
end $$;

revoke all on function ocais_private.phase7d_patient_owner(text,boolean),
  ocais_private.phase7d_fields(jsonb,text[]),ocais_private.phase7d_booking_allowed(uuid,uuid),
  ocais_private.phase7d_adult(uuid),ocais_private.phase7d_guardian_allowed(uuid,uuid,text),
  ocais_private.phase7d_hospitals(),ocais_private.phase7d_doctors()
  from public,anon,authenticated,service_role;
revoke all on function public.phase7d_patient(text,jsonb),public.phase7d_resolve_card(text,text),
  public.phase7d_complete_registration(text,text,text,timestamptz,text,integer,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.phase7d_patient(text,jsonb),public.phase7d_resolve_card(text,text),
  public.phase7d_complete_registration(text,text,text,timestamptz,text,integer,text,boolean) to service_role;
