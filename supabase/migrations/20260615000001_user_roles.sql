-- Org admin assignment: let the platform owner promote a user to 'org_admin'
-- (or demote back to 'member') for their organization.
--
-- The profiles.role column already exists (see 20260612000001_organizations.sql),
-- but column-level grants block authenticated users — including the owner, who is
-- also the `authenticated` role — from updating it directly (see
-- 20260612000003_security_hardening.sql). Route owner-driven role changes through
-- a SECURITY DEFINER RPC that checks the platform-owner flag itself, mirroring
-- admin_set_user_organization.

create or replace function public.admin_set_user_role(target_user uuid, target_role text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then
    raise exception 'NOT_AUTHORIZED';
  end if;
  if target_role not in ('member', 'org_admin') then
    raise exception 'INVALID_ROLE';
  end if;
  update public.profiles set role = target_role where id = target_user;
end; $$;

revoke execute on function public.admin_set_user_role(uuid, text) from public, anon;
grant  execute on function public.admin_set_user_role(uuid, text) to authenticated;
