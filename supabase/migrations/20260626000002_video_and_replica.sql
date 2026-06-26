-- Phase 2 storage for the two new demo types.
--
-- Video Mix extends demo_steps: each step is either a moving 'clip' or a frozen
-- 'still', carries clip trim/speed/mute metadata, and a list of time-bound callouts.
--
-- Replica Mode adds two tables mirroring the demo_steps storage + RLS pattern:
--   replica_screens  — one self-contained HTML screen per captured page
--   replica_linkmaps — per-demo click→screen map plus Personalize variables

-- ─────────────────────────────────────────────────────────────────────────────
-- Video Mix: per-step columns (meaningful only for demo_type = 'video')
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.demo_steps
  add column if not exists media_kind text not null default 'still',          -- 'clip' | 'still'
  add column if not exists clip       jsonb,                                   -- { src, in, out, speed, muted, hold }
  add column if not exists callouts   jsonb not null default '[]'::jsonb;      -- [{ id, kind, title, body, at, duration, color, transition }]

-- ─────────────────────────────────────────────────────────────────────────────
-- Replica Mode: captured screens
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.replica_screens (
  id          uuid primary key default gen_random_uuid(),
  demo_id     uuid not null references public.demos(id) on delete cascade,
  label       text not null default 'Screen',
  html        text not null default '',                                        -- self-contained HTML blob
  position    integer not null default 0,                                      -- order within the demo
  base_url    text,                                                            -- original captured URL
  captured_at timestamptz not null default now(),
  edits       jsonb not null default '{}'::jsonb,                              -- content/guide/mask edits keyed by element
  created_at  timestamptz not null default now()
);

create index if not exists replica_screens_demo_id_position_idx
  on public.replica_screens (demo_id, position);

-- ─────────────────────────────────────────────────────────────────────────────
-- Replica Mode: link map + personalize variables (one row per demo)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.replica_linkmaps (
  id         uuid primary key default gen_random_uuid(),
  demo_id    uuid not null unique references public.demos(id) on delete cascade,
  map        jsonb not null default '{}'::jsonb,                               -- { screenId: { selector: targetScreenId } }
  variables  jsonb not null default '[]'::jsonb,                               -- [{ id, name, kind, value, places }]
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security — mirrors demo_steps: owners read/write their demo's rows;
-- anyone may read rows belonging to a published demo.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.replica_screens  enable row level security;
alter table public.replica_linkmaps enable row level security;

drop policy if exists "replica_screens_select_own" on public.replica_screens;
create policy "replica_screens_select_own"
  on public.replica_screens for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
drop policy if exists "replica_screens_public_read" on public.replica_screens;
create policy "replica_screens_public_read"
  on public.replica_screens for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
drop policy if exists "replica_screens_write_own" on public.replica_screens;
create policy "replica_screens_write_own"
  on public.replica_screens for all
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));

drop policy if exists "replica_linkmaps_select_own" on public.replica_linkmaps;
create policy "replica_linkmaps_select_own"
  on public.replica_linkmaps for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
drop policy if exists "replica_linkmaps_public_read" on public.replica_linkmaps;
create policy "replica_linkmaps_public_read"
  on public.replica_linkmaps for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
drop policy if exists "replica_linkmaps_write_own" on public.replica_linkmaps;
create policy "replica_linkmaps_write_own"
  on public.replica_linkmaps for all
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
