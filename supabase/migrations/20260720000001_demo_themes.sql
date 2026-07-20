-- Personal demo themes: per-user reusable color sets applied to a demo's style
-- (Demo settings → Style → Demo themes). Colors are SNAPSHOT into demos.style
-- when a theme is applied (mirrors shares.brand_snapshot), so the public
-- players never read this table and no anon policy is needed.
--
-- Replaces the org-scoped 20260719 draft that never shipped: themes belong to
-- the user who created them, not the workspace (for now).

create extension if not exists pgcrypto;

create table if not exists public.demo_themes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null default 'Untitled theme',
  -- { color, beaconStyle, cardBg, buttonBg, buttonText } — mirrors DemoThemeColors.
  colors     jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists demo_themes_user_idx on public.demo_themes (user_id);
-- At most one personal default per user (the service clears before setting).
create unique index if not exists demo_themes_one_default_per_user
  on public.demo_themes (user_id) where is_default;

-- Row Level Security — owner-only, same shape as public.demos.
alter table public.demo_themes enable row level security;

create policy "demo_themes_own"
  on public.demo_themes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
