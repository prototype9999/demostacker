-- Content Hub — shareable hubs replacing the Content Stack tab.
--
-- A hub packages demos, videos and docs for buyers in one of two layouts:
--   * 'stack'      — the guided playlist (optionally Booth-mode kiosk)
--   * 'collection' — a customer-branded landing page
--
-- Hubs are first-class rows (unlike legacy stacks, which live only inside the
-- per-user user_configs JSONB blob) so they can power the Team hubs /
-- Shared-with-me / Archived tabs and per-hub publish state. Content, brand and
-- page copy stay JSONB — the app autosaves whole documents (same pattern as
-- user_configs / shares.stack_snapshot) and the sharing granularity is the row.
--
-- Also extends the existing sharing infrastructure with a 'hub' target kind:
--   * collab_shares — internal shares reference the hub row (live ref) + a role
--   * shares        — public links freeze a hub_snapshot (self-contained anon
--                     payload, stable analytics denominator — same rationale as
--                     stack_snapshot in 20260613000001_create_shares.sql)

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- hubs
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.hubs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,  -- frozen from creator's profile
  name            text not null default 'Untitled hub',
  layout          text not null default 'stack'  check (layout in ('stack','collection')),
  booth_enabled   boolean not null default false,
  status          text not null default 'draft'  check (status in ('draft','live')),
  archived_at     timestamptz,                   -- null = active
  template        text not null default 'eval'   check (template in ('eval','event','exec','onboarding')),
  content         jsonb not null default '{"topics":[]}'::jsonb,  -- { topics: HubTopic[] }
  brand           jsonb not null default '{}'::jsonb,             -- HubBrand (palette, logo, page options)
  page            jsonb not null default '{}'::jsonb,             -- HubPage (text overrides + stats)
  legacy_event_id text,                          -- DemoEvent.id this hub was imported from
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists hubs_user_idx on public.hubs (user_id, created_at desc);
create index if not exists hubs_org_idx  on public.hubs (organization_id, created_at desc);
-- One imported hub per legacy stack per user — makes the auto-import idempotent.
create unique index if not exists hubs_legacy_uniq on public.hubs (user_id, legacy_event_id)
  where legacy_event_id is not null;

alter table public.hubs enable row level security;

-- Owners have full CRUD.
drop policy if exists hubs_select_own on public.hubs;
create policy hubs_select_own on public.hubs for select
  using (auth.uid() = user_id);

-- Team hubs tab: org-mates read each other's hubs (same own-profile subquery
-- pattern as teams_select_org in 20260614000002_teams.sql).
drop policy if exists hubs_select_org on public.hubs;
create policy hubs_select_org on public.hubs for select
  using (
    organization_id is not null
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
  );

drop policy if exists hubs_insert_own on public.hubs;
create policy hubs_insert_own on public.hubs for insert
  with check (
    auth.uid() = user_id
    and (organization_id is null
         or organization_id = (select organization_id from public.profiles where id = auth.uid()))
  );

drop policy if exists hubs_update_own on public.hubs;
create policy hubs_update_own on public.hubs for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists hubs_delete_own on public.hubs;
create policy hubs_delete_own on public.hubs for delete
  using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- collab_shares: 'hub' target kind (live ref) + a stored role for the recipient
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.collab_shares
  add column if not exists hub_id uuid references public.hubs(id) on delete cascade,
  add column if not exists role   text not null default 'view' check (role in ('view','edit'));

alter table public.collab_shares drop constraint if exists collab_target_chk;
alter table public.collab_shares add constraint collab_target_chk check (
  (target_kind = 'demo'  and demo_id is not null          and stack_snapshot is null and brand_profile_id is null and hub_id is null) or
  (target_kind = 'stack' and stack_snapshot is not null   and demo_id is null        and brand_profile_id is null and hub_id is null) or
  (target_kind = 'brand' and brand_profile_id is not null and demo_id is null        and stack_snapshot is null   and hub_id is null) or
  (target_kind = 'hub'   and hub_id is not null           and demo_id is null        and stack_snapshot is null   and brand_profile_id is null)
);

create index if not exists collab_shares_hub_idx on public.collab_shares (hub_id);

-- Shared-with-me tab: recipients of a hub collab share (individual or org-wide)
-- read the hub. Created here — after collab_shares.hub_id exists — because
-- policy bodies are validated at creation time.
drop policy if exists hubs_select_collab on public.hubs;
create policy hubs_select_collab on public.hubs for select
  using (exists (
    select 1 from public.collab_shares c
    where c.hub_id = hubs.id
      and c.target_kind = 'hub'
      and (
        c.recipient_id = auth.uid()
        or (c.scope = 'org' and c.organization_id =
            (select organization_id from public.profiles where id = auth.uid()))
      )
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- shares: 'hub' target kind — public links freeze a hub snapshot
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.shares
  add column if not exists hub_id       uuid references public.hubs(id) on delete cascade,
  add column if not exists hub_snapshot jsonb;

alter table public.shares drop constraint if exists shares_target_chk;
alter table public.shares add constraint shares_target_chk check (
  (target_kind = 'demo'  and demo_id is not null        and stack_snapshot is null and hub_snapshot is null) or
  (target_kind = 'stack' and stack_snapshot is not null and demo_id is null        and hub_snapshot is null) or
  (target_kind = 'hub'   and hub_snapshot is not null   and demo_id is null        and stack_snapshot is null)
);

create index if not exists shares_hub_idx on public.shares (hub_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- get_share_by_token: add hub_snapshot to the viewer-safe payload. Return shape
-- changes, so drop + recreate (same dance as 20260616000001).
-- ─────────────────────────────────────────────────────────────────────────────
drop function if exists public.get_share_by_token(text);

create function public.get_share_by_token(p_token text)
returns table (
  id             uuid,
  title          text,
  target_kind    text,
  audience       text,
  demo_id        uuid,
  stack_snapshot jsonb,
  brand_snapshot jsonb,
  slug           text,
  require_email  boolean,
  hub_snapshot   jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email, s.hub_snapshot
  from public.shares s
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
