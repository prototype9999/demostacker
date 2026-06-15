-- Teams — org-shared groupings of colleagues (e.g. "Sales Australia", "Marketing US").
--
-- A team belongs to an organization and is VISIBLE TO and USABLE BY everyone in that
-- org (so anyone can share to it). The creator and org admins (profiles.role =
-- 'org_admin') may rename a team and manage its membership; everyone else is
-- read-only. Builds on the collaboration feature (20260614000001_collab.sql) and
-- reuses can_collab_share_to() for the same-org membership check.

create extension if not exists pgcrypto;

-- can_edit_team()'s body references public.teams, which is created further down in
-- this same migration; defer SQL-function body validation so the in-file creation
-- order (helpers first, then the table) does not trip check_function_bodies.
set local check_function_bodies = off;

-- ─────────────────────────────────────────────────────────────────────────────
-- Helpers (SECURITY DEFINER, mirroring is_superadmin) — used inside RLS so the
-- cross-user reads they need (role + team ownership) bypass profiles' own-row RLS
-- and never recurse.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.is_org_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'org_admin' from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_org_admin() to authenticated;

-- May the caller rename / delete / manage membership of this team? True if they
-- created it, or they are an org_admin in the SAME org as the team.
create or replace function public.can_edit_team(p_team uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.teams t
    where t.id = p_team
      and (
        t.created_by = auth.uid()
        or (
          public.is_org_admin()
          and t.organization_id = (select organization_id from public.profiles where id = auth.uid())
        )
      )
  );
$$;
grant execute on function public.can_edit_team(uuid) to authenticated;

-- The caller's full org roster (incl. self, no limit). profiles RLS is own-row
-- only, so this SECURITY DEFINER RPC is the only way to resolve a SET of member
-- ids to display names. Org is re-derived from auth.uid() (never trusted input).
create or replace function public.list_org_members()
returns table (id uuid, full_name text, email text, role text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email, p.role
  from public.profiles p
  where p.organization_id = (select organization_id from public.profiles where id = auth.uid())
    and p.organization_id is not null
  order by coalesce(p.full_name, p.email);
$$;
grant execute on function public.list_org_members() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- teams
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.teams (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null default 'Untitled team',
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists teams_org_idx on public.teams (organization_id, created_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- team_members
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.team_members (
  team_id  uuid not null references public.teams(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user_idx on public.team_members (user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.teams        enable row level security;
alter table public.team_members enable row level security;

-- teams: any org member reads teams in their org; a member creates teams in their
-- own org; only the creator / org_admin (via can_edit_team) renames or deletes.
create policy "teams_select_org"
  on public.teams for select
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  );
create policy "teams_insert_member"
  on public.teams for insert
  with check (
    created_by = auth.uid()
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
  );
create policy "teams_update_editor"
  on public.teams for update
  using (public.can_edit_team(id) or public.is_superadmin())
  with check (public.can_edit_team(id) or public.is_superadmin());
create policy "teams_delete_editor"
  on public.teams for delete
  using (public.can_edit_team(id) or public.is_superadmin());

-- team_members: visible to anyone who can see the parent team (same org). The
-- subquery references `teams` only, and `teams` policies never reference
-- `team_members`, so there is no policy cycle. Editors add same-org members;
-- editors remove anyone, and a member may always remove themselves (leave).
create policy "team_members_select_org"
  on public.team_members for select
  using (exists (
    select 1 from public.teams t
    where t.id = team_members.team_id
      and (
        t.organization_id = (select organization_id from public.profiles where id = auth.uid())
        or public.is_superadmin()
      )
  ));
create policy "team_members_insert_editor"
  on public.team_members for insert
  with check (
    (public.can_edit_team(team_id) or public.is_superadmin())
    and (public.can_collab_share_to(user_id) or user_id = auth.uid())
  );
create policy "team_members_delete_editor"
  on public.team_members for delete
  using (
    public.can_edit_team(team_id)
    or user_id = auth.uid()
    or public.is_superadmin()
  );
