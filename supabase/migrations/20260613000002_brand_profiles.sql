-- Sharing & Analytics (Phase 2) — reusable org-level brand profiles for
-- personalized recipient landing pages, plus a brand snapshot on shares.
--
-- A brand profile belongs to an organization (multi-tenant, see
-- 20260612000001_organizations.sql). The anonymous recipient page never reads
-- this table: the chosen profile is SNAPSHOT into shares.brand_snapshot at
-- share-creation time (mirrors the Phase-1 stack snapshot), so branding renders
-- with no anon access to org-private rows.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- brand_profiles
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.brand_profiles (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null default 'Untitled brand',
  logo_url        text,
  primary_color   text not null default '#FA7A05',                 -- buttons / accents
  header_color    text not null default '#14213D',                 -- landing header bar
  welcome_headline text,
  welcome_body    text,
  cta_label       text,
  cta_url         text,
  booking_url     text,                                            -- "Book a call" target
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists brand_profiles_org_idx on public.brand_profiles (organization_id);

-- A frozen copy of the chosen brand profile, read by the anon recipient page.
alter table public.shares add column if not exists brand_snapshot jsonb;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security — a member manages their own org's brand profiles; the
-- platform owner manages all. No anon policy (recipient page uses the snapshot).
-- The caller's org is read from their own profile row (allowed by profiles_select_self).
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.brand_profiles enable row level security;

create policy "brand_select_own_org"
  on public.brand_profiles for select
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  );

create policy "brand_write_own_org"
  on public.brand_profiles for all
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  )
  with check (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    or public.is_superadmin()
  );
