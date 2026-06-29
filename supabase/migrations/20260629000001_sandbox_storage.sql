-- Sandbox Mode (beta) storage.
--
-- Sandbox demos (demo_type = 'sandbox') are live, self-contained HTML clones of
-- captured pages. Three tables, additive — Standard / Video / Clone (replica) and
-- their demo_steps storage are untouched. RLS mirrors demo_steps: owners read and
-- write their own rows; anyone may read rows belonging to a PUBLISHED demo.
--
--   sandbox_screens   — one captured page per row (HTML lives in Storage; the row
--                       holds the public URL + per-element text edits)
--   sandbox_linkmaps  — one row per demo: click→screen wiring
--   sandbox_events    — viewer interaction events for analytics

-- ─────────────────────────────────────────────────────────────────────────────
-- sandbox_screens
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.sandbox_screens (
  id          uuid primary key default gen_random_uuid(),
  demo_id     uuid not null references public.demos(id) on delete cascade,
  label       text not null default 'Screen',
  html_url    text not null,                                                   -- public Storage URL of the captured HTML
  position    integer not null default 0,                                      -- order within the demo
  base_url    text,                                                            -- original captured URL
  edits       jsonb not null default '{}'::jsonb,                              -- { cssSelector: newTextContent }
  captured_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index if not exists sandbox_screens_demo_id_position_idx
  on public.sandbox_screens (demo_id, position);

-- ─────────────────────────────────────────────────────────────────────────────
-- sandbox_linkmaps — one row per demo: { screenId: { cssSelector: targetScreenId } }
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.sandbox_linkmaps (
  id         uuid primary key default gen_random_uuid(),
  demo_id    uuid not null unique references public.demos(id) on delete cascade,
  map        jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- sandbox_events — viewer interactions (best-effort analytics)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.sandbox_events (
  id          bigint generated always as identity primary key,
  demo_id     uuid not null references public.demos(id) on delete cascade,
  screen_id   uuid references public.sandbox_screens(id) on delete cascade,
  session_id  text,
  selector    text,
  occurred_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index if not exists sandbox_events_demo_id_idx
  on public.sandbox_events (demo_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
--   screens + linkmaps: owners read/write their demo's rows; anyone reads rows of
--   a published demo (mirrors demo_steps / the retired replica_* tables).
--   events: anyone may INSERT (anon viewers log interactions); owners read their own.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.sandbox_screens  enable row level security;
alter table public.sandbox_linkmaps enable row level security;
alter table public.sandbox_events   enable row level security;

-- sandbox_screens
drop policy if exists "sandbox_screens_select_own" on public.sandbox_screens;
create policy "sandbox_screens_select_own"
  on public.sandbox_screens for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
drop policy if exists "sandbox_screens_public_read" on public.sandbox_screens;
create policy "sandbox_screens_public_read"
  on public.sandbox_screens for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
drop policy if exists "sandbox_screens_write_own" on public.sandbox_screens;
create policy "sandbox_screens_write_own"
  on public.sandbox_screens for all
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));

-- sandbox_linkmaps
drop policy if exists "sandbox_linkmaps_select_own" on public.sandbox_linkmaps;
create policy "sandbox_linkmaps_select_own"
  on public.sandbox_linkmaps for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
drop policy if exists "sandbox_linkmaps_public_read" on public.sandbox_linkmaps;
create policy "sandbox_linkmaps_public_read"
  on public.sandbox_linkmaps for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
drop policy if exists "sandbox_linkmaps_write_own" on public.sandbox_linkmaps;
create policy "sandbox_linkmaps_write_own"
  on public.sandbox_linkmaps for all
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));

-- sandbox_events — anon insert (best-effort), owner read
drop policy if exists "sandbox_events_insert_anon" on public.sandbox_events;
create policy "sandbox_events_insert_anon"
  on public.sandbox_events for insert
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
drop policy if exists "sandbox_events_select_own" on public.sandbox_events;
create policy "sandbox_events_select_own"
  on public.sandbox_events for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
