-- Sharing & Analytics (Phase 1)
-- Outbound sharing of demos and stacks to external prospects, plus the data the
-- Shared Analytics dashboard reads. Mirrors the conventions already in the repo:
--   * relational + RLS like demos (20260604000001_create_demos.sql)
--   * anon writes via `insert with check (true)` like leads (20260513000001_create_leads.sql)
--
-- A demo share references the demo by id (demos already allow public read of
-- published rows). A stack (a Booth-mode "event") lives only inside the per-user
-- user_configs JSONB blob, so it is SNAPSHOT into the share row at creation time —
-- giving the anon recipient page a self-contained payload and a stable analytics
-- denominator.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- shares
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.shares (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  demo_id          uuid references public.demos(id) on delete cascade,    -- demo target (live ref)
  stack_snapshot   jsonb,                                                 -- frozen DemoEvent (stack target)
  target_kind      text not null,                                         -- 'demo' | 'stack'
  audience         text not null default 'public',                        -- 'public' | 'invite'
  title            text not null default 'Untitled share',                -- denormalized for the dashboard
  share_token      text unique not null default encode(gen_random_bytes(12), 'hex'),
  brand_profile_id uuid,                                                  -- Phase 2 (nullable, no FK yet)
  status           text not null default 'active',                        -- 'active' | 'revoked'
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint shares_target_chk check (
    (target_kind = 'demo'  and demo_id is not null and stack_snapshot is null) or
    (target_kind = 'stack' and stack_snapshot is not null and demo_id is null)
  )
);
create index if not exists shares_user_idx  on public.shares (user_id, created_at desc);
create index if not exists shares_token_idx on public.shares (share_token);

-- ─────────────────────────────────────────────────────────────────────────────
-- share_recipients  (invited emails; one per-recipient token so opens attribute
-- even before the email is re-entered on the welcome page)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.share_recipients (
  id              uuid primary key default gen_random_uuid(),
  share_id        uuid not null references public.shares(id) on delete cascade,
  email           text not null,
  name            text,
  company         text,
  recipient_token text unique not null default encode(gen_random_bytes(12), 'hex'),
  invited_at      timestamptz not null default now(),
  first_opened_at timestamptz,
  last_opened_at  timestamptz
);
create index if not exists share_recipients_share_idx on public.share_recipients (share_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- share_events  (the tracking log; anon-insertable, best-effort analytics)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.share_events (
  id           bigint generated always as identity primary key,
  share_id     uuid not null references public.shares(id) on delete cascade,
  recipient_id uuid references public.share_recipients(id) on delete set null,  -- null for public viewers
  session_id   text not null,                                                   -- anon localStorage uuid
  email        text,                                                            -- captured email (optional)
  event_type   text not null,                                                   -- 'open'|'step_view'|'complete'|'return'
  step_index   integer,
  duration_ms  integer,
  created_at   timestamptz not null default now()
);
create index if not exists share_events_share_idx     on public.share_events (share_id, created_at);
create index if not exists share_events_recipient_idx on public.share_events (recipient_id);
create index if not exists share_events_session_idx   on public.share_events (share_id, session_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.shares           enable row level security;
alter table public.share_recipients enable row level security;
alter table public.share_events     enable row level security;

-- shares: owners get full control; anyone may read ACTIVE shares by token
-- (mirrors demos_public_read_published — the recipient page always filters by token).
create policy "shares_select_own"
  on public.shares for select using (auth.uid() = user_id);
create policy "shares_public_read_active"
  on public.shares for select using (status = 'active');
create policy "shares_insert_own"
  on public.shares for insert with check (auth.uid() = user_id);
create policy "shares_update_own"
  on public.shares for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "shares_delete_own"
  on public.shares for delete using (auth.uid() = user_id);

-- share_recipients: owner-only read/write through the parent share. NO anon select
-- (emails are PII) — anon resolution happens only via the token-gated RPC below.
create policy "recipients_select_own"
  on public.share_recipients for select
  using (exists (select 1 from public.shares s where s.id = share_id and s.user_id = auth.uid()));
create policy "recipients_write_own"
  on public.share_recipients for all
  using (exists (select 1 from public.shares s where s.id = share_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.shares s where s.id = share_id and s.user_id = auth.uid()));

-- share_events: anon insert (best-effort tracking, mirrors leads insert_lead);
-- owners read their own analytics through the parent share. No anon select.
create policy "events_insert_anon"
  on public.share_events for insert with check (true);
create policy "events_select_own"
  on public.share_events for select
  using (exists (select 1 from public.shares s where s.id = share_id and s.user_id = auth.uid()));

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC: resolve an invited recipient by their per-recipient token WITHOUT exposing
-- the share_recipients table (which holds PII) to anon. Security definer + a
-- token gate in the body is the only anon read path.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.get_recipient_by_token(p_token text)
returns table (recipient_id uuid, share_token text, email text, recipient_name text)
language sql
security definer
set search_path = public
as $$
  select r.id, s.share_token, r.email, r.name
  from public.share_recipients r
  join public.shares s on s.id = r.share_id
  where r.recipient_token = p_token and s.status = 'active'
  limit 1;
$$;

grant execute on function public.get_recipient_by_token(text) to anon, authenticated;
