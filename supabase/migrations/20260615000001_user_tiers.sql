-- User tiering: redefine profiles.role from 'member'|'org_admin' to a three-tier
-- org-scoped system: 'viewer' | 'creator' | 'admin'.
--
--   viewer  — default for every new signup. Can view + share stacks/demos, but
--             cannot create demos, create teams, or see analytics.
--   creator — viewer + create/edit demos + analytics.
--   admin   — creator + manage teams + manage the org (users, roles, invites).
--
-- The platform owner (is_superadmin) is independent of role and stays untouched.
-- Existing data is remapped to preserve current abilities: every former 'member'
-- becomes a 'creator' (they could already create), and 'org_admin' becomes 'admin'.
-- Only brand-new signups default to 'viewer'.
--
-- can_create()/can_edit_team() bodies reference public.profiles/public.teams which
-- already exist (this migration runs after teams), so no deferral is needed, but we
-- keep parity with the teams migration to be safe.
set local check_function_bodies = off;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Remap existing roles, switch the default, and constrain the domain.
-- ─────────────────────────────────────────────────────────────────────────────
update public.profiles set role = 'creator' where role = 'member';
update public.profiles set role = 'admin'   where role = 'org_admin';

alter table public.profiles alter column role set default 'viewer';

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add  constraint profiles_role_check
  check (role in ('viewer', 'creator', 'admin'));

-- A disabled user is locked out of the org: the invite-user edge function bans
-- their auth account and flips this flag. Disabling is reversible (unlike deletion).
alter table public.profiles add column if not exists disabled boolean not null default false;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Helper functions.
-- is_org_admin() now means "admin tier". This single change re-points
-- can_edit_team() and every teams RLS policy onto the new admin tier.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.is_org_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_org_admin() to authenticated;

-- May the caller create content (demos)? True for creator/admin tiers and the
-- platform owner. Used by the demos INSERT policy.
create or replace function public.can_create()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select role in ('creator', 'admin') or is_superadmin
       from public.profiles where id = auth.uid()),
    false);
$$;
revoke execute on function public.can_create() from public, anon;
grant  execute on function public.can_create() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. RLS: gate demo creation on the creator/admin tiers.
-- Owners keep update/delete/select on demos they already own, so a user demoted
-- to viewer is not locked out of content they previously made — they just can't
-- create new demos.
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists "demos_insert_own" on public.demos;
create policy "demos_insert_creator"
  on public.demos for insert
  with check (auth.uid() = user_id and public.can_create());

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. RLS: gate team creation on the creator/admin tiers (creators are "team
-- leads": they create teams and manage the ones they create). The creator becomes
-- the team's owner (created_by), and can_edit_team() already lets the owner — or
-- any org admin — rename it and manage membership, so teams_update_editor /
-- teams_delete_editor / team_members_* need no change.
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists "teams_insert_member" on public.teams;
create policy "teams_insert_team_lead"
  on public.teams for insert
  with check (
    created_by = auth.uid()
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
    and public.can_create()
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Org-admin RPCs (SECURITY DEFINER). Mirror admin_set_user_organization, but
-- authorize ORG ADMINS acting WITHIN THEIR OWN ORG (superadmin always allowed).
-- The caller's org is re-derived from auth.uid() and never taken from input.
-- These are the only sanctioned way to change role / unassign a user, because the
-- column-level grants in 20260612000003 deny authenticated UPDATE on profiles.role.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.admin_set_user_role(target_user uuid, new_role text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  caller_org uuid;
begin
  if new_role not in ('viewer', 'creator', 'admin') then
    raise exception 'INVALID_ROLE';
  end if;
  if not (public.is_org_admin() or public.is_superadmin()) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  select organization_id into caller_org from public.profiles where id = auth.uid();

  -- Superadmin may set any in-scope user; an org admin only users in their own org.
  -- Never modify a platform owner's row through this path.
  update public.profiles
     set role = new_role
   where id = target_user
     and is_superadmin = false
     and (public.is_superadmin() or organization_id = caller_org);

  if not found then
    raise exception 'NOT_AUTHORIZED';
  end if;
end; $$;
revoke execute on function public.admin_set_user_role(uuid, text) from public, anon;
grant  execute on function public.admin_set_user_role(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Re-expose the org roster including the new `disabled` flag so the Org Admin
-- table can render and toggle the disabled state. Same SECURITY DEFINER scoping as
-- the original (caller's own org, derived from auth.uid()). A column added to the
-- RETURNS TABLE requires dropping the function first.
-- ─────────────────────────────────────────────────────────────────────────────
drop function if exists public.list_org_members();
create function public.list_org_members()
returns table (id uuid, full_name text, email text, role text, disabled boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email, p.role, p.disabled
  from public.profiles p
  where p.organization_id = (select organization_id from public.profiles where id = auth.uid())
    and p.organization_id is not null
  order by coalesce(p.full_name, p.email);
$$;
grant execute on function public.list_org_members() to authenticated;
