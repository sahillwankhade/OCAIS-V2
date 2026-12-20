-- A setup login remains valid for the setup RPC only. Preserve the exact
-- Phase 5 bearer resolver and apply the additional gate to business reads.
alter function ocais_private.bound_identity() rename to verified_bearer_identity;
create function ocais_private.bound_identity() returns jsonb
language sql stable security definer set search_path='' as $$
  select identity from (select ocais_private.verified_bearer_identity() as identity) actor
  where ocais_private.branch_live((identity->>'hospitalId')::uuid)
$$;

alter function ocais_private.authorize_station(uuid,text,public.device_type) rename to verified_station;
create function ocais_private.authorize_station(p_device_id uuid,p_credential text,p_type public.device_type)
returns ocais_private.station_leases language plpgsql security definer set search_path='' as $$
declare lease ocais_private.station_leases;
begin
  lease := ocais_private.verified_station(p_device_id,p_credential,p_type);
  if lease.device_id is null or not ocais_private.branch_live(lease.hospital_id) then return null; end if;
  return lease;
end $$;
revoke all on function ocais_private.bound_identity(),
  ocais_private.authorize_station(uuid,text,public.device_type) from public,anon,authenticated,service_role;

-- A branch may lose readiness between request and decision. Also retire leases
-- on suspension so a later reactivation cannot revive a prior device credential.
create function ocais_private.branch_stage_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.stage='active' then
    perform 1 from ocais_private.branch_readiness r
      join ocais_private.branch_invites i on i.branch=r.branch
      join ocais_private.branch_people p on p.person=i.person and p.staff_id=i.account
      join ocais_private.verified_operators v on v.person_id=p.person and v.staff_id=i.account
      join public.staff_accounts a on a.id=i.account
      join auth.users u on u.id=a.auth_user_id
      where r.branch=new.id and r.revision=new.revision and r.valid_until>clock_timestamp()
        and p.revoked_at is null and v.revoked_at is null and v.ready_at<=clock_timestamp()
        and u.deleted_at is null and u.banned_until is null and not u.is_anonymous
        and u.email='hospital-'||a.id::text||'@staff.ocais.invalid'
      for share of r,p,v,a,u;
    if not found then raise exception 'Activation prerequisites unavailable'; end if;
  elsif new.stage='suspended' then
    update ocais_private.station_leases set revoked_at=clock_timestamp(),credential_hash=null
      where hospital_id=new.id and revoked_at is null;
  end if;
  return new;
end $$;
revoke all on function ocais_private.branch_stage_guard() from public,anon,authenticated,service_role;
create trigger branch_stage_change before update of stage on ocais_private.branch_cases
  for each row when (old.stage is distinct from new.stage)
  execute function ocais_private.branch_stage_guard();

-- No second credential for an already mapped human, even when contact changes.
create function ocais_private.branch_invite_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.state in ('proposed','approved','issued','prepared') then
    if exists (select from ocais_private.verified_operators v where v.person_id=new.person
      and v.staff_id is not null and (v.staff_id<>new.account or v.revoked_at is not null))
      or not exists(select from ocais_private.branch_people p where p.person=new.person and p.revoked_at is null
        and ((new.reuse and p.staff_id=new.account) or (not new.reuse and p.staff_id is null))) then
      raise exception 'Independent identity review required';
    end if;
  end if;
  return new;
end $$;
revoke all on function ocais_private.branch_invite_guard() from public,anon,authenticated,service_role;
create trigger branch_invite_binding before insert or update of state on ocais_private.branch_invites
  for each row execute function ocais_private.branch_invite_guard();
