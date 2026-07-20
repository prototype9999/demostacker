-- Workspace demo themes: reusable per-organization color sets applied to a
-- demo's style (Demo settings → Style → Demo themes). Colors are SNAPSHOT into
-- demos.style when a theme is applied (mirrors shares.brand_snapshot), so the
-- public players never read this table and no anon policy is needed.

create extension if not exists pgcrypto;

create table if not exists public.demo_themes (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null default 'Untitled theme',
  -- { color, beaconStyle, cardBg, buttonBg, buttonText } — mirrors DemoThemeColors.
  colors          jsonb not null default '{}'::jsonb,
  is_default      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists demo_themes_org_idx on public.demo_themes (organization_id);
-- At most one workspace default per org (the service clears before setting).
create unique index if not exists demo_themes_one_default_per_org
  on public.demo_themes (organization_id) where is_default;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security — a member manages their own org's themes; the platform
-- owner manages all. Same shape as brand_profiles.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.demo_themes enable row level security;

create policy "demo_themes_select_own_org"
  on public.demo_themes for select
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  );

create policy "demo_themes_write_own_org"
  on public.demo_themes for all
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  )
  with check (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  );
