-- Dedicated capabilities. No existing delegate inherits onboarding powers.
alter table ocais_private.privileged_delegations drop constraint privileged_delegations_capability_check;
alter table ocais_private.privileged_delegations add constraint privileged_delegations_capability_check check (
  capability in ('request','review','execute','contain','appoint_request','appoint_review',
    'patient_recovery_request','patient_recovery_review','patient_history_request','patient_history_review',
    'branch_request','branch_review','branch_issue'));

create function ocais_private.branch_proof(proof uuid[], capability_name text)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select from ocais_private.verified_operators v
    join ocais_private.privileged_delegations d on d.operator_mapping=v.id
    join public.platform_operators o on o.id=v.operator_id and o.disabled_at is null
    join auth.users u on u.id=o.auth_user_id and u.deleted_at is null and u.banned_until is null
    join public.auth_factors f on f.portal='admin' and f.account_id=o.id
    where array[v.person_id,v.version,d.version,v.operator_id]=proof and d.capability=capability_name
      and d.hospital_id is null and v.ready_at<=now() and v.revoked_at is null and d.revoked_at is null)
$$;
revoke all on function ocais_private.branch_proof(uuid[],text) from public,anon,authenticated,service_role;

create function public.branch_command(p_actor text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  op text := p_input->>'action';
  target uuid := (p_input->>'branch')::uuid;
  req uuid := (p_input->>'request')::uuid;
  note text := nullif(btrim(p_input->>'reason'),'');
  digest bytea := extensions.digest((p_input-'invitation')::text,'sha256');
  previous ocais_private.branch_commands;
  b ocais_private.branch_cases;
  i ocais_private.branch_invites;
  person ocais_private.branch_people;
  proof uuid[];
  native uuid;
  capability_name text;
  profile jsonb;
  result jsonb;
  v_actor uuid;
  identity_data jsonb;
  is_setup boolean := op in ('setup','status');
begin
  if p_actor is null or op is null then return null; end if;
  perform ocais_private.lock_administrator_guard();
  native := ocais_private.privileged_native_session(p_actor);
  if native is null then return null; end if;
  if is_setup then
    select ocais_private.portal_session_identity(s) into identity_data from public.app_sessions s
      join ocais_private.staff_session_contexts c on c.native_id=s.auth_session_id
      where s.token_hash=p_actor and s.portal='hospital' and s.expires_at>clock_timestamp()
      and ocais_private.staff_clock_valid(s,clock_timestamp()) for share of s;
    if identity_data->>'role' is distinct from 'admin' or identity_data->>'hospitalId' is distinct from target::text
      then return null; end if;
    v_actor := (identity_data->>'staffId')::uuid;
  else
    capability_name := case
      when op in ('approve','correct','approveAdmin','decide') then 'branch_review'
      when op in ('invite','revoke') then 'branch_issue'
      else 'branch_request' end;
    proof := ocais_private.privileged_actor(native,null,capability_name,op not in ('list','read'));
    if op in ('list','read') and proof is null then
      capability_name := 'branch_review';
      proof := ocais_private.privileged_actor(native,null,capability_name,false);
      if proof is null then
        capability_name := 'branch_issue';
        proof := ocais_private.privileged_actor(native,null,capability_name,false);
      end if;
    end if;
    if not ocais_private.branch_proof(proof,capability_name) then return null; end if;
    v_actor := proof[4];
  end if;
  if op='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',r.profile->>'name',
      'status',c.status,'stage',c.stage) order by c.created_at desc)
      from ocais_private.branch_cases c join ocais_private.branch_revisions r
      on (c.id,c.revision)=(r.branch,r.revision)),'[]'::jsonb);
  end if;
  if target is null then return null; end if;
  if op not in ('read','status') then
    if req is null then return null; end if;
    select * into previous from ocais_private.branch_commands where branch_commands.actor=v_actor and request_id=req;
    if found then
      if previous.fingerprint=digest then return previous.result; end if;
      return null;
    end if;
  end if;
  select * into b from ocais_private.branch_cases where id=target for update;
  if not found then
    if op<>'save' or (p_input->>'version')::integer is distinct from 0 or exists(select from public.hospitals where id=target)
      then return null; end if;
    insert into ocais_private.branch_cases(id) values(target) returning * into b;
  end if;
  select r.profile into profile from ocais_private.branch_revisions r where r.branch=target and r.revision=b.revision;
  select * into i from ocais_private.branch_invites where branch=target for update;
  if op='status' then
    if b.stage not in ('setup','active') then return null; end if;
    return jsonb_build_object('stage',b.stage,'version',b.version,'departments',b.setup_departments);
  elsif op='read' then
    insert into public.audit_logs(user_id,role,action,entity_type,entity_id,request_id)
      values(v_actor,'superadmin','branch_read','branch',target,req);
    return jsonb_build_object('branch',target,'profile',case when capability_name='branch_issue'
      then jsonb_build_object('name',profile->>'name') else profile end,'version',b.version,'revision',b.revision,
      'status',b.status,'stage',b.stage,'reason',b.reason,'pending',b.pending_action,'admin',i.state,
      'reuse',i.reuse,'expires',i.expires_at,'departments',b.setup_departments);
  end if;
  if (p_input->>'version')::integer is distinct from b.version then return null; end if;
  b.version := b.version+1;
  if op='save' then
    if b.status='submitted' or jsonb_typeof(p_input->'profile') is distinct from 'object'
      or (i.state='consumed' and (select jsonb_object_agg(key,value) from jsonb_each(profile)
        where key like 'admin%' or key in ('employee','employment','joining','existingStaff')) is distinct from
        (select jsonb_object_agg(key,value) from jsonb_each(p_input->'profile')
        where key like 'admin%' or key in ('employee','employment','joining','existingStaff'))) then
      raise exception 'Invalid revision';
    end if;
    b.revision := b.revision+1;
    b.maker := proof;
    b.status := 'draft';
    b.reviewer := null;
    b.pending_action := null;
    b.reason := null;
    insert into ocais_private.branch_revisions(branch,revision,profile,author)
      values(target,b.revision,p_input->'profile',v_actor);
    if i.state<>'consumed' then
      update ocais_private.branch_invites set state='revoked',invitation=null,enrollment=null,pin_digest=null,envelope=null where branch=target;
    end if;
  elsif op='submit' and b.status='draft' and b.maker=proof and ocais_private.branch_complete(profile) then
    b.status := 'submitted';
  elsif op in ('approve','correct') and b.status='submitted' and note is not null
    and proof[1]<>b.maker[1] and ocais_private.branch_proof(b.maker,'branch_request') then
    if op='correct' then
      b.status := 'correction';
    else
      if not ocais_private.branch_complete(profile) or p_input->'verified' is distinct from 'true'::jsonb then return null; end if;
      b.status := 'verified';
      b.approved_revision := b.revision;
      b.reviewer := proof;
      if b.stage='registration' then
        insert into public.hospitals(id,name,address,city,state,pincode,phone,email)
          values(target,profile->>'name',profile->>'address',profile->>'city',profile->>'state',
            profile->>'pin',profile->>'phone',profile->>'email');
        b.stage := 'setup';
      else
        update public.hospitals set name=profile->>'name', address=profile->>'address',city=profile->>'city',
          state=profile->>'state',pincode=profile->>'pin',phone=profile->>'phone',email=profile->>'email' where id=target;
      end if;
    end if;
    b.reason := note;
  elsif op='setup' and b.stage='setup' and b.status='verified' then
    select array_agg(distinct btrim(value)) into b.setup_departments
      from jsonb_array_elements_text(p_input->'departments') where btrim(value)<>'' and length(value)<=100;
    if b.setup_departments is null or cardinality(b.setup_departments)>100 then return null; end if;
    update public.hospitals set departments=b.setup_departments where id=target;
    b.pending_action := null;
  elsif op='propose' and b.status='verified' and b.stage='setup' and (i.state is null or i.state='revoked') then
    select * into person from ocais_private.branch_people where email=lower(profile->>'adminEmail')
      and full_name=profile->>'adminName' and revoked_at is null for update;
    if not found or person.person in (proof[1],b.reviewer[1],b.maker[1]) then return null; end if;
    insert into ocais_private.branch_invites(branch,revision,person,account,reuse,maker,state)
      values(target,b.revision,person.person,coalesce(person.staff_id,gen_random_uuid()),person.staff_id is not null,proof,'proposed')
      on conflict(branch) do update set revision=excluded.revision,person=excluded.person,
        account=excluded.account,reuse=excluded.reuse,maker=excluded.maker,checker=null,state='proposed';
  elsif op='approveAdmin' and i.state='proposed' and proof[1] not in (i.maker[1],i.person)
    and note is not null and ocais_private.branch_proof(i.maker,'branch_request') and b.status='verified'
    and p_input->'verified'='true'::jsonb then
    update ocais_private.branch_invites set checker=proof,state='approved' where branch=target;
  elsif op='invite' and i.state in ('approved','issued','prepared') and b.status='verified'
    and b.stage='setup' and proof[1]<>i.person and ocais_private.branch_proof(i.maker,'branch_request')
    and ocais_private.branch_proof(i.checker,'branch_review') and (p_input->>'invitation') ~ '^[a-f0-9]{64}$'
    and exists(select from ocais_private.branch_people where branch_people.person=i.person and revoked_at is null)
    and ocais_private.branch_proof(b.reviewer,'branch_review') and ocais_private.branch_proof(b.maker,'branch_request') then
    update ocais_private.branch_invites set state='issued',invitation=p_input->>'invitation',
      expires_at=clock_timestamp()+interval '15 minutes',enrollment=null,pin_digest=null,envelope=null where branch=target;
  elsif op='revoke' and i.state in ('proposed','approved','issued','prepared') then
    update ocais_private.branch_invites set state='revoked',invitation=null,enrollment=null,pin_digest=null,envelope=null where branch=target;
  elsif op in ('activate','suspend','reactivate') and note is not null and b.pending_action is null
    and ((op='suspend' and b.stage='active') or (b.status='verified' and
      ((op='activate' and b.stage='setup') or (op='reactivate' and b.stage='suspended')))) then
    b.pending_action := op;
    b.requester := proof;
    b.reason := note;
  elsif op='decide' and b.pending_action is not null and proof[1]<>b.requester[1]
    and ocais_private.branch_proof(b.requester,'branch_request') and note is not null then
    if b.pending_action='suspend' then
      b.stage := 'suspended';
    else
      if b.status<>'verified' or not ocais_private.branch_proof(b.reviewer,'branch_review')
        or not ocais_private.branch_proof(b.maker,'branch_request') or not ocais_private.branch_complete(profile) or b.setup_departments is null
        or i.state is distinct from 'consumed' or not exists (
          select from ocais_private.branch_readiness r where r.branch=target and r.revision=b.revision and r.valid_until>clock_timestamp())
        or not exists(select from public.staff_role_grants g
          join public.staff_memberships m on m.id=g.membership_id
          join public.staff_identities si on si.staff_id=m.staff_id
          join public.staff_accounts a on a.id=si.staff_id
          join public.auth_factors f on f.account_id=a.id and f.portal='hospital'
          where m.staff_id=i.account and g.hospital_id=target and g.role='admin'
          and m.approval_audit_id is not null and g.approval_audit_id is not null
          and g.revoked_at is null and m.revoked_at is null and si.revoked_at is null
          and a.disabled_at is null and a.deleted_at is null) then return null; end if;
      b.stage := 'active';
    end if;
    update public.staff_memberships set scope_version=gen_random_uuid() where hospital_id=target;
    b.pending_action := null;
    b.reason := note;
  else return null;
  end if;
  if op in ('correct','approve','approveAdmin','decide','activate','suspend','reactivate') then
    insert into ocais_private.branch_reviews(branch,revision,version,decision,reason,actor)
      values(target,b.revision,b.version,op,note,proof);
  end if;
  update ocais_private.branch_cases set version=b.version,revision=b.revision,approved_revision=b.approved_revision,
    maker=b.maker,reviewer=b.reviewer,status=b.status,stage=b.stage,pending_action=b.pending_action,
    requester=b.requester,reason=b.reason,setup_departments=b.setup_departments where id=target;
  perform ocais_private.branch_record(b,v_actor,req,op);
  result := jsonb_build_object('branch',target,'version',b.version,'status',b.status,'stage',b.stage);
  insert into ocais_private.branch_commands(actor,request_id,fingerprint,result) values(v_actor,req,digest,result);
  return result;
end $$;
revoke all on function public.branch_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.branch_command(text,jsonb) to service_role;
