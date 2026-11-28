-- Live Capture (Tier 2 / "Replicate"-style sandbox).
--
-- Unlike Replica Mode (which stores N self-contained DOM snapshots), a live
-- capture stores ONE entry document (scripts intact) plus a recorded network log
-- (fetch/XHR responses). The viewer re-runs the app's own JS against that log so
-- the prospect gets a genuinely interactive sandbox — the only approach that works
-- for canvas-rendered apps like analytics SPA.
--
-- Both blobs live in the public `media` bucket (heavy; far over the row/Edge limits);
-- this table just records their URLs. RLS mirrors replica_screens.

-- Allow the new demo type.
alter table public.demos
  drop constraint if exists demos_demo_type_check;
alter table public.demos
  add constraint demos_demo_type_check
  check (demo_type in ('standard', 'video', 'replica', 'live'));

create table if not exists public.live_captures (
  id          uuid primary key default gen_random_uuid(),
  demo_id     uuid not null unique references public.demos(id) on delete cascade,
  entry_url   text,                                                              -- public Storage URL of the gzipped entry HTML
  log_url     text,                                                              -- public Storage URL of the gzipped network log (JSON)
  base_url    text,                                                              -- original captured URL (for runtime URL resolution)
  captured_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index if not exists live_captures_demo_id_idx on public.live_captures (demo_id);

-- Row Level Security — mirrors replica_screens: owners read/write their demo's row;
-- anyone may read the row of a published demo (so the public sandbox can load it).
alter table public.live_captures enable row level security;

drop policy if exists "live_captures_select_own" on public.live_captures;
create policy "live_captures_select_own"
  on public.live_captures for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
drop policy if exists "live_captures_public_read" on public.live_captures;
create policy "live_captures_public_read"
  on public.live_captures for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
drop policy if exists "live_captures_write_own" on public.live_captures;
create policy "live_captures_write_own"
  on public.live_captures for all
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
