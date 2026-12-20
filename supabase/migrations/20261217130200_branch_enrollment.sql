-- Trusted backend verifies PIN policy and possession of the prepared TOTP before commit.
create function public.branch_enroll(p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  op text := p_input->>'action';
  target uuid := (p_input->>'branch')::uuid;
  req uuid := (p_input->>'request')::uuid;
  b ocais_private.branch_cases;
  i ocais_private.branch_invites;
  nominee ocais_private.branch_people;
  profile jsonb;
  existing jsonb;
  membership uuid := gen_random_uuid();
  grant_id uuid := gen_random_uuid();
  audit_id uuid;
  principal uuid;
  result jsonb;
begin
  if req is null or target is null or op is null then return null; end if;
  perform ocais_private.lock_administrator_guard();
  select * into b from ocais_private.branch_cases where id=target for update;
  select * into i from ocais_private.branch_invites where branch=target for update;
  if not found then return null; end if;
  if i.state='consumed' then
    if op='recover' and i.request_id=req and i.enrollment=p_input->>'enrollment' then
      return jsonb_build_object('account',i.account,'branch',target);
    end if;
    return null;
  end if;
  select * into nominee from ocais_private.branch_people where person=i.person and revoked_at is null for update;
  if not found or b.status<>'verified' or b.stage<>'setup' or b.revision<>i.revision
    or i.expires_at is null or i.expires_at<=clock_timestamp()
    or not ocais_private.branch_proof(i.maker,'branch_request')
    or not ocais_private.branch_proof(i.checker,'branch_review')
    or not ocais_private.branch_proof(b.reviewer,'branch_review')
    or not ocais_private.branch_proof(b.maker,'branch_request') then return null; end if;
  select r.profile into profile from ocais_private.branch_revisions r where r.branch=target and r.revision=i.revision;
  if not ocais_private.branch_complete(profile) or lower(profile->>'adminEmail')<>nominee.email
    or profile->>'adminName'<>nominee.full_name or (profile->>'joining')::date>current_date
    or nullif(profile->>'endDate','')::date<current_date then return null; end if;
  if op='prepare' and not i.reuse and i.state='issued' and i.invitation=p_input->>'invitation'
    and (p_input->>'enrollment') ~ '^[a-f0-9]{64}$' and (p_input->>'pin') like 'scrypt$%'
    and nominee.staff_id is null then
    update ocais_private.branch_invites set state='prepared',invitation=null,
      enrollment=p_input->>'enrollment',factor=(p_input->>'factor')::uuid,envelope=p_input->>'envelope',
      pin_digest=p_input->>'pin',expires_at=least(expires_at,clock_timestamp()+interval '5 minutes')
      where branch=target;
    update ocais_private.branch_cases set version=version+1 where id=target returning * into b;
    perform ocais_private.branch_record(b,i.account,req,'prepare');
    return jsonb_build_object('prepared',true);
  elsif op='reuse' and i.reuse and i.state='issued' and i.invitation=p_input->>'invitation' then
    select ocais_private.scoped_staff_identity(s) into existing from public.app_sessions s
      where s.token_hash=p_input->>'session' and s.portal='hospital' and s.created_at>clock_timestamp()-interval '5 minutes'
      for share;
    if existing->>'staffId' is distinct from i.account::text or nominee.staff_id is distinct from i.account
      or not exists(select from public.auth_factors where portal='hospital' and account_id=i.account) then return null; end if;
  elsif op in ('challenge','finish') and not i.reuse and i.state='prepared'
    and i.enrollment=p_input->>'enrollment' and nominee.staff_id is null then
    if exists(select from public.staff_accounts where lower(email)=nominee.email) then return null; end if;
    if op='challenge' then
      return jsonb_build_object('account',i.account,'factor',i.factor,'envelope',i.envelope);
    end if;
    principal := public.lookup_reserved_principal(i.account,'hospital');
    if principal is null or principal is distinct from (p_input->>'principal')::uuid
      or (p_input->>'factor')::uuid is distinct from i.factor
      or (p_input->>'step')::bigint is null
      or abs((p_input->>'step')::bigint-floor(extract(epoch from clock_timestamp())/30))>1 then return null; end if;
    insert into public.staff_accounts(id,hospital_id,role,auth_user_id,full_name,email,pin_hash)
      values(i.account,target,'admin',principal,nominee.full_name,nominee.email,i.pin_digest);
    insert into public.auth_factors(id,portal,account_id,encrypted_secret,last_step)
      values(i.factor,'hospital',i.account,i.envelope,(p_input->>'step')::bigint);
    insert into public.audit_logs(user_id,role,action,entity_type,entity_id,request_id)
      values(i.checker[4],'superadmin','staff_identity_verified','authentication',i.account,req) returning id into audit_id;
    insert into public.staff_identities(staff_id,verified_audit_id) values(i.account,audit_id);
    update ocais_private.branch_people set staff_id=i.account where person=i.person;
    insert into ocais_private.verified_operators(staff_id,person_id,ready_at) values(i.account,i.person,clock_timestamp());
  else return null;
  end if;
  if not exists(select from ocais_private.verified_operators where staff_id=i.account
    and person_id=i.person and revoked_at is null and ready_at<=clock_timestamp()) then
    raise exception 'Identity not verified';
  end if;
  insert into public.audit_logs(hospital_id,user_id,role,action,entity_type,entity_id,request_id)
    values(target,i.checker[4],'superadmin','staff_membership_approved','authentication',membership,req) returning id into audit_id;
  insert into public.staff_memberships(id,hospital_id,staff_id,employee_id,approval_audit_id)
    values(membership,target,i.account,profile->>'employee',audit_id);
  insert into public.audit_logs(hospital_id,user_id,role,action,entity_type,entity_id,request_id)
    values(target,i.checker[4],'superadmin','staff_role_approved','authentication',grant_id,req) returning id into audit_id;
  insert into public.staff_role_grants(id,membership_id,hospital_id,role,approval_audit_id)
    values(grant_id,membership,target,'admin',audit_id);
  update ocais_private.branch_invites set state='consumed',consumed_at=clock_timestamp(),
    request_id=req,invitation=null,envelope=null,pin_digest=null where branch=target;
  update ocais_private.branch_cases set version=version+1 where id=target returning * into b;
  perform ocais_private.branch_record(b,i.account,req,'enrolled');
  result := jsonb_build_object('account',i.account,'branch',target);
  return result;
end $$;
revoke all on function public.branch_enroll(jsonb) from public,anon,authenticated;
grant execute on function public.branch_enroll(jsonb) to service_role;

-- Deny even legacy desk writes to setup and suspended tenants.
create function ocais_private.require_live_branch() returns trigger language plpgsql security definer set search_path='' as $$
declare h uuid;
begin
  if tg_table_name='payments' then
    select hospital_id into h from public.appointments where id=new.appointment_id;
  else h := new.hospital_id; end if;
  if not ocais_private.branch_live(h) then raise exception 'Branch not active'; end if;
  return new;
end $$;
revoke all on function ocais_private.require_live_branch() from public,anon,authenticated,service_role;
create trigger gate_branch_visits before insert or update on public.appointments
  for each row execute function ocais_private.require_live_branch();
create trigger gate_branch_collection before insert on public.payments
  for each row execute function ocais_private.require_live_branch();
