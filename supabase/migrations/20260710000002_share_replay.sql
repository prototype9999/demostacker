-- Session replay (Analytics phase 2). A privacy-lean interaction stream that
-- lets the owner reconstruct what a viewer did inside a shared hub as a
-- scrubbable, video-like playback — WITHOUT recording pixels. The viewer's
-- tracker samples cursor movement, scrolling and clicks (passive listeners,
-- no permission prompt, no screen/tab/keystroke capture) and flushes coalesced
-- batches here. One row per ~10s flush keeps the row count in line with the
-- existing heartbeat cadence; each row carries many samples in `samples`.
--
-- Anonymous viewers can INSERT (mirrors share_events / sandbox_events); only the
-- share owner can read, via the parent share. Coordinates are normalized to the
-- viewport (0..1000) so they replay at any player size and carry no pixel data.

create table if not exists public.share_replay_batches (
  id           bigint generated always as identity primary key,
  share_id     uuid not null references public.shares(id) on delete cascade,
  recipient_id uuid references public.share_recipients(id) on delete set null,
  -- The viewer's per-browser tracker session (matches share_events.session_id).
  session_id   text not null,
  -- Monotonic flush index within the session (tie-breaker for ordering).
  seq          int  not null default 0,
  -- Epoch ms of the batch's first sample; each sample's `t` is a ms offset from it.
  base_ms      bigint not null,
  viewport_w   int,
  viewport_h   int,
  -- Coalesced samples: [{ t, k, x, y }] — k: 'm' move | 's' scroll | 'c' click;
  -- x/y normalized 0..1000 of the viewport (scroll uses y as the scroll fraction).
  samples      jsonb not null,
  created_at   timestamptz not null default now()
);

create index if not exists share_replay_share_session_idx
  on public.share_replay_batches (share_id, session_id, base_ms);

alter table public.share_replay_batches enable row level security;

-- Best-effort anon insert (like events_insert_anon on share_events).
create policy "replay_insert_anon"
  on public.share_replay_batches for insert
  with check (true);

-- Owner-only read, scoped through the parent share.
create policy "replay_select_owner"
  on public.share_replay_batches for select
  using (exists (
    select 1 from public.shares s
    where s.id = share_id and s.user_id = auth.uid()
  ));
