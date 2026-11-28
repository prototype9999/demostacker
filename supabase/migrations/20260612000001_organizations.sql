-- Organizations / multi-tenancy.
-- Every user "rolls up" to a single organization, joined via a company code at signup.
-- Organizations carry per-org feature flags (e.g. {"calculator": true}) so the experience
-- can be customized per company. The platform owner (is_superadmin) manages everything.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- organizations
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  join_code   text unique not null,                 -- the "company code" used at signup
  features    jsonb not null default '{}'::jsonb,   -- e.g. {"calculator": true}
  seat_limit  integer not null default 0,           -- 0 = unlimited license
  created_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- profiles  (1:1 with auth.users; holds org membership + platform role)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  email           text,
  full_name       text,
  role            text not null default 'member',   -- 'member' | 'org_admin'
  is_superadmin   boolean not null default false,   -- platform owner
  created_at      timestamptz not null default now()
);
create index if not exists profiles_organization_id_idx on public.profiles (organization_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Helper: is the caller the platform owner?
-- SECURITY DEFINER (runs as table owner) so it bypasses RLS on profiles and never
-- recurses when referenced inside profiles/organizations policies.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.is_superadmin()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_superadmin from public.profiles where id = auth.uid()), false);
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- New-user handler: resolve the org from the company_code in signup metadata,
-- enforce the required code + seat license, then create the profile.
-- Raising here makes the signUp fail, so an invalid code never creates a user.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  org  public.organizations%rowtype;
  used integer;
begin
  select * into org from public.organizations
    where join_code = nullif(new.raw_user_meta_data->>'company_code', '');

  if org.id is null then
    raise exception 'INVALID_COMPANY_CODE';
  end if;

  if org.seat_limit > 0 then
    select count(*) into used from public.profiles where organization_id = org.id;
    if used >= org.seat_limit then
      raise exception 'ORG_SEATS_FULL';
    end if;
  end if;

  insert into public.profiles (id, organization_id, email, full_name)
  values (
    new.id,
    org.id,
    new.email,
    nullif(new.raw_user_meta_data->>'full_name', '')
  );
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- Signup UX pre-check: validate a code (and seat availability) before submitting,
-- so the form can show friendly errors. The trigger above is still authoritative.
-- Returns: { valid: bool, name?: text, seatsAvailable?: bool }
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.check_company_code(code text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  org  public.organizations%rowtype;
  used integer;
begin
  select * into org from public.organizations where join_code = code;
  if org.id is null then
    return jsonb_build_object('valid', false);
  end if;
  if org.seat_limit > 0 then
    select count(*) into used from public.profiles where organization_id = org.id;
    if used >= org.seat_limit then
      return jsonb_build_object('valid', true, 'name', org.name, 'seatsAvailable', false);
    end if;
  end if;
  return jsonb_build_object('valid', true, 'name', org.name, 'seatsAvailable', true);
end; $$;

grant execute on function public.is_superadmin()            to authenticated;
grant execute on function public.check_company_code(text)   to anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.organizations enable row level security;
alter table public.profiles      enable row level security;

-- profiles: read own; superadmin reads all; users update their own row; superadmin full write.
create policy profiles_select_self  on public.profiles for select using (auth.uid() = id);
create policy profiles_select_admin on public.profiles for select using (public.is_superadmin());
create policy profiles_update_self  on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy profiles_admin_write  on public.profiles for all
  using (public.is_superadmin()) with check (public.is_superadmin());

-- organizations: a member reads their own org; superadmin has full CRUD.
create policy orgs_select_member on public.organizations for select
  using (id = (select organization_id from public.profiles where id = auth.uid()));
create policy orgs_admin_all on public.organizations for all
  using (public.is_superadmin()) with check (public.is_superadmin());

-- ─────────────────────────────────────────────────────────────────────────────
-- Backfill existing users + seed the platform owner + a starter org.
-- ─────────────────────────────────────────────────────────────────────────────
insert into public.profiles (id, email)
  select id, email from auth.users
  on conflict (id) do nothing;

update public.profiles set is_superadmin = true
  where id = (select id from auth.users where email = 'cristian.gomez.se@gmail.com');

-- Starter org so the owner can register test accounts immediately (safe to delete later).
insert into public.organizations (name, join_code, features, seat_limit)
  values ('DemoStacker', 'STRATEGY', '{"calculator": true}'::jsonb, 0)
  on conflict (join_code) do nothing;
