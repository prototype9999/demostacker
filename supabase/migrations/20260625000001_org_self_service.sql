-- Org-admin self-service: let an admin-tier member edit their own organization's
-- profile (currently just the display name) and surface member join dates on the
-- redesigned Org Admin page.
--
-- Direct writes to public.organizations are superadmin-only (orgs_admin_all in
-- 20260612000001_organizations.sql). Rather than widen that RLS, we add a narrow
-- SECURITY DEFINER RPC that re-authorizes "admin within own org" server-side —
-- mirroring admin_set_user_role in 20260615000001_user_tiers.sql. The org is always
-- re-derived from auth.uid(); the caller never passes an org id.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Rename the caller's own organization (admin tier or platform owner).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.org_rename(new_name text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  trimmed   text := btrim(coalesce(new_name, ''));
  caller_org uuid;
begin
  if trimmed = '' then
    raise exception 'EMPTY_NAME';
  end if;
  if not (public.is_org_admin() or public.is_superadmin()) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  select organization_id into caller_org from public.profiles where id = auth.uid();
  if caller_org is null then
    raise exception 'NO_ORG';
  end if;

  update public.organizations set name = trimmed where id = caller_org;
end; $$;
revoke execute on function public.org_rename(text) from public, anon;
grant  execute on function public.org_rename(text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Re-expose the org roster including created_at so the Members table can show a
-- "Joined" column. Same SECURITY DEFINER scoping as before (caller's own org,
-- derived from auth.uid()). Adding a column to the RETURNS TABLE requires dropping
-- the function first.
-- ─────────────────────────────────────────────────────────────────────────────
drop function if exists public.list_org_members();
create function public.list_org_members()
returns table (id uuid, full_name text, email text, role text, disabled boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email, p.role, p.disabled, p.created_at
  from public.profiles p
  where p.organization_id = (select organization_id from public.profiles where id = auth.uid())
    and p.organization_id is not null
  order by coalesce(p.full_name, p.email);
$$;
grant execute on function public.list_org_members() to authenticated;
