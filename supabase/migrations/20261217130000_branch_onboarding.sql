-- 7B. Private drafts exist before a branch receives a tenant row.
create table ocais_private.branch_cases (
  id uuid primary key,
  version integer not null default 0,
  revision integer not null default 0,
  approved_revision integer,
  maker uuid[],
  reviewer uuid[],
  status text not null default 'draft' check (status in ('draft','submitted','correction','verified')),
  stage text not null default 'registration' check (stage in ('registration','setup','active','suspended')),
  pending_action text check (pending_action in ('activate','suspend','reactivate')),
  requester uuid[],
  reason text,
  setup_departments text[],
  created_at timestamptz not null default now()
);
create table ocais_private.branch_revisions (
  branch uuid references ocais_private.branch_cases,
  revision integer,
  profile jsonb not null check (jsonb_typeof(profile)='object' and octet_length(profile::text)<=1500000),
  author uuid not null,
  created_at timestamptz not null default now(),
  primary key(branch,revision)
);
create table ocais_private.branch_reviews (
  branch uuid not null,
  revision integer not null,
  version integer not null,
  decision text not null,
  reason text not null,
  actor uuid[] not null,
  decided_at timestamptz not null default now(),
  primary key(branch,version),
  foreign key(branch,revision) references ocais_private.branch_revisions
);
create table ocais_private.branch_commands (
  actor uuid, request_id uuid, fingerprint bytea not null,
  result jsonb not null, created_at timestamptz not null default now(),
  primary key(actor,request_id)
);
create table ocais_private.branch_events (
  branch uuid references ocais_private.branch_cases,
  version integer, event_id uuid unique not null default gen_random_uuid(),
  kind text not null, actor uuid not null, request_id uuid not null,
  occurred_at timestamptz not null default clock_timestamp(),
  published_at timestamptz, primary key(branch,version)
);
create index branch_outbox_due on ocais_private.branch_events(occurred_at) where published_at is null;

-- Independently verified person/contact binding. No browser or service writer.
create table ocais_private.branch_people (
  person uuid primary key,
  email text unique not null check (email=lower(btrim(email))),
  full_name text not null,
  verification_ref uuid not null,
  staff_id uuid unique references public.staff_identities,
  revoked_at timestamptz
);
create table ocais_private.branch_invites (
  branch uuid primary key references ocais_private.branch_cases,
  revision integer not null, person uuid not null references ocais_private.branch_people,
  account uuid not null, reuse boolean not null,
  maker uuid[] not null, checker uuid[], state text not null
    check (state in ('proposed','approved','issued','prepared','consumed','revoked')),
  invitation text unique, expires_at timestamptz, enrollment text unique,
  pin_digest text, factor uuid, envelope text,
  consumed_at timestamptz, request_id uuid,
  foreign key(branch,revision) references ocais_private.branch_revisions
);
-- Empty until authoritative 7C staffing evidence. Only isolated owner fixtures populate this contract.
create table ocais_private.branch_readiness (
  branch uuid primary key references ocais_private.branch_cases,
  revision integer not null, verified_doctor uuid not null, reception_coverage uuid not null,
  schedule_approval uuid not null, policy_approval uuid not null, valid_until timestamptz not null
);
do $$
declare t text;
begin
  foreach t in array array['branch_cases','branch_revisions','branch_reviews','branch_commands',
    'branch_events','branch_people','branch_invites','branch_readiness'] loop
    execute format('alter table ocais_private.%I enable row level security',t);
    execute format('revoke all on ocais_private.%I from public, anon, authenticated, service_role',t);
  end loop;
end $$;

create function ocais_private.branch_complete(p jsonb) returns boolean
language plpgsql stable set search_path='' as $$
declare k text;
begin
  if jsonb_typeof(p) is distinct from 'object' then return false; end if;
  foreach k in array array['name','type','ownership','address','locality','city','district','state',
    'pin','country','phone','email','representative','designation','repPhone','repEmail',
    'identityProof','addressProof','contactProof','authorityProof','license','adminName','adminEmail',
    'employee','adminDesignation','employment','joining','adminAuthority'] loop
    if nullif(btrim(p->>k),'') is null or jsonb_typeof(p->k)<>'string' then return false; end if;
  end loop;
  foreach k in array array['email','repEmail','adminEmail'] loop
    if p->>k !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then return false; end if;
  end loop;
  foreach k in array array['phone','repPhone','mobile','secondary','whatsapp'] loop
    if nullif(p->>k,'') is not null and regexp_replace(p->>k,'[ +()-]','','g') !~ '^[0-9]{7,15}$'
      then return false; end if;
  end loop;
  if lower(p->>'country')='india' and p->>'pin' !~ '^[1-9][0-9]{5}$' then return false; end if;
  if exists(select from jsonb_each_text(p) f where (f.key like '%Proof' or f.key in ('adminAuthority','exemption'))
    and lower(btrim(f.value)) in ('missing','unverified','conflicting','unknown','pending','rejected')) then return false; end if;
  if p->>'license' not in ('required','exempt') then return false; end if;
  if p->>'license'='required' then
    foreach k in array array['registration','authority','licenceProof'] loop
      if nullif(btrim(p->>k),'') is null then return false; end if;
    end loop;
    if (nullif(p->>'issued','') is null or nullif(p->>'expires','') is null)
      and nullif(btrim(p->>'dateException'),'') is null then return false; end if;
    if nullif(p->>'issued','')::date > current_date or nullif(p->>'expires','')::date < current_date
      or nullif(p->>'issued','')::date > nullif(p->>'expires','')::date
      or nullif(p->>'exemption','') is not null then return false; end if;
  elsif nullif(btrim(p->>'exemption'),'') is null or nullif(p->>'registration','') is not null
     or nullif(p->>'authority','') is not null or nullif(p->>'issued','') is not null
     or nullif(p->>'expires','') is not null or nullif(p->>'licenceProof','') is not null then return false;
  end if;
  if nullif(p->>'parent','') is not null and nullif(btrim(p->>'organizationProof'),'') is null then return false; end if;
  if nullif(p->>'endDate','')::date < (p->>'joining')::date then return false; end if;
  perform (p->>'joining')::date;
  return true;
exception when invalid_datetime_format or datetime_field_overflow then return false;
end $$;

create function ocais_private.branch_live(h uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select not exists(select from ocais_private.branch_cases where id=h and stage<>'active')
$$;
revoke all on function ocais_private.branch_live(uuid) from public;
grant execute on function ocais_private.branch_live(uuid) to anon,authenticated;
create policy branch_directory_active on public.hospitals as restrictive for select to anon,authenticated
  using (ocais_private.branch_live(id));
create policy branch_hours_active on public.hospitals as restrictive for update to authenticated
  using (ocais_private.branch_live(id)) with check (ocais_private.branch_live(id));

-- Preserve the Phase 5 scope resolver, including denial of suspended or stale contexts.
alter function ocais_private.staff_scope(uuid,uuid) rename to verified_staff_scope;
create function ocais_private.staff_scope(p_staff uuid,p_grant uuid)
returns table(identity jsonb,versions uuid[]) language sql stable security definer set search_path='' as $$
  select s.identity,s.versions from ocais_private.verified_staff_scope(p_staff,p_grant) s
  left join ocais_private.branch_cases b on b.id=(s.identity->>'hospitalId')::uuid
  where b.id is null or b.stage='active' or (b.stage='setup' and s.identity->>'role'='admin')
$$;
revoke all on function ocais_private.staff_scope(uuid,uuid),ocais_private.branch_complete(jsonb)
  from public,anon,authenticated,service_role;

create function ocais_private.branch_record(b ocais_private.branch_cases, actor uuid, req uuid, action text)
returns void language plpgsql set search_path='' as $$
begin
  insert into ocais_private.branch_events(branch,version,actor,request_id,kind)
    values(b.id,b.version,actor,req,action);
  insert into public.audit_logs(user_id,role,action,entity_type,entity_id,request_id,metadata)
    values(actor,case when action in ('setup','enrolled') then 'admin' when action='prepare' then 'nominee' else 'superadmin' end,
      'branch_'||action,'branch',b.id,req,jsonb_build_object('version',b.version,'revision',b.revision));
end $$;
revoke all on function ocais_private.branch_record(ocais_private.branch_cases,uuid,uuid,text)
  from public,anon,authenticated,service_role;
