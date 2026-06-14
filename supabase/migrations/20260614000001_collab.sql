-- Internal Collaboration — sharing content with colleagues inside an organization.
--
-- This is SEPARATE from the external `shares` feature (20260613000001_create_shares.sql),
-- which targets anonymous prospects via tokens. Here everything stays org-internal and
-- RLS-scoped to authenticated colleagues — there is no token and no anon read path.
--
-- A user can share a Demo (referenced by id), a Demo Stack (a DemoEvent snapshot, since
-- stacks live only inside the sharer's user_configs JSONB), or a Brand/Template profile
-- (referenced by id; brand_profiles are already org-readable, so this is a spotlight).
-- Each share fans out one `notifications` row per recipient for the in-app inbox.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- profiles: per-user email opt-out for collaboration notifications (default ON).
-- Profile columns use column-level grants (see 20260612000006), so grant UPDATE
-- on just this column to the authenticated role.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists notify_by_email boolean not null default true;
grant update (notify_by_email) on public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- collab_shares — the durable share artifact (one row per recipient per item).
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.collab_shares (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  sharer_id        uuid not null references auth.users(id) on delete cascade,
  recipient_id     uuid not null references auth.users(id) on delete cascade,
  target_kind      text not null,                                          -- 'demo' | 'stack' | 'brand'
  demo_id          uuid references public.demos(id) on delete cascade,     -- demo target (live ref)
  stack_snapshot   jsonb,                                                  -- frozen DemoEvent (stack target)
  brand_profile_id uuid references public.brand_profiles(id) on delete cascade, -- brand target (ref)
  title            text not null default 'Untitled',                       -- denormalized for the inbox
  message          text,
  created_at       timestamptz not null default now(),
  constraint collab_target_chk check (
    (target_kind = 'demo'  and demo_id is not null          and stack_snapshot is null and brand_profile_id is null) or
    (target_kind = 'stack' and stack_snapshot is not null   and demo_id is null        and brand_profile_id is null) or
    (target_kind = 'brand' and brand_profile_id is not null and demo_id is null        and stack_snapshot is null)
  )
);
create index if not exists collab_shares_recipient_idx on public.collab_shares (recipient_id, created_at desc);
create index if not exists collab_shares_sharer_idx    on public.collab_shares (sharer_id, created_at desc);
create index if not exists collab_shares_org_idx       on public.collab_shares (organization_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- notifications — the generic in-app inbox (one row per recipient per event).
-- Kept separate from collab_shares so each recipient has an independent read_at.
-- `payload` is denormalized (actor_name, title, target_kind, + the small stack
-- snapshot) because a recipient cannot read the actor's profile row.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.notifications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,  -- recipient
  organization_id uuid not null references public.organizations(id) on delete cascade,
  type            text not null default 'collab_share',
  actor_id        uuid references auth.users(id) on delete set null,
  collab_share_id uuid references public.collab_shares(id) on delete cascade,
  payload         jsonb not null default '{}'::jsonb,
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists notifications_user_idx   on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.collab_shares enable row level security;
alter table public.notifications enable row level security;

-- Helper: may the caller share with `recipient`? True only when both belong to the
-- same (non-null) organization. SECURITY DEFINER because verifying the recipient's
-- org requires reading their profile row, which the caller's RLS hides — the caller
-- is always re-derived from auth.uid() inside, so nothing is trusted from input.
create or replace function public.can_collab_share_to(recipient uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles me
    join public.profiles them on them.organization_id = me.organization_id
    where me.id = auth.uid()
      and them.id = recipient
      and me.organization_id is not null
  );
$$;
grant execute on function public.can_collab_share_to(uuid) to authenticated;

-- collab_shares: both parties read; only the sharer inserts (into their own org, to a
-- colleague in that same org); either party may delete (un-share / dismiss).
create policy "collab_select_party"
  on public.collab_shares for select
  using (auth.uid() = sharer_id or auth.uid() = recipient_id);
create policy "collab_insert_sharer"
  on public.collab_shares for insert
  with check (
    auth.uid() = sharer_id
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
    and public.can_collab_share_to(recipient_id)
  );
create policy "collab_delete_party"
  on public.collab_shares for delete
  using (auth.uid() = sharer_id or auth.uid() = recipient_id);

-- notifications: a user reads/updates/deletes ONLY their own. No client insert —
-- cross-user rows are written by the notify-colleague edge function (service role).
create policy "notif_select_own"
  on public.notifications for select using (auth.uid() = user_id);
create policy "notif_update_own"
  on public.notifications for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "notif_delete_own"
  on public.notifications for delete using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Demo read access for a collab recipient. The base policies (20260604000001) are
-- owner-only / published-only; these add a third OR'd path so a colleague the demo
-- was shared with can read it (to view it and create their own editable copy).
-- ─────────────────────────────────────────────────────────────────────────────
create policy "demos_select_collab"
  on public.demos for select
  using (exists (
    select 1 from public.collab_shares c
    where c.demo_id = demos.id and c.recipient_id = auth.uid() and c.target_kind = 'demo'
  ));
create policy "demo_steps_select_collab"
  on public.demo_steps for select
  using (exists (
    select 1 from public.demos d
    join public.collab_shares c on c.demo_id = d.id
    where d.id = demo_steps.demo_id and c.recipient_id = auth.uid() and c.target_kind = 'demo'
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC: colleague search. profiles RLS only exposes the caller's own row, so this
-- SECURITY DEFINER function is the ONLY path to discover org-mates by name/email.
-- The caller's org is re-derived from auth.uid() inside the body (never trusted
-- from input); self is excluded and results are bounded.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.search_org_members(query text)
returns table (id uuid, full_name text, email text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email
  from public.profiles p
  where p.organization_id = (select organization_id from public.profiles where id = auth.uid())
    and p.organization_id is not null
    and p.id <> auth.uid()
    and (
      query is null or query = ''
      or p.email ilike '%' || query || '%'
      or coalesce(p.full_name, '') ilike '%' || query || '%'
    )
  order by coalesce(p.full_name, p.email)
  limit 20;
$$;
grant execute on function public.search_org_members(text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC: bulk "mark all read" (server-authoritative read_at = now()). A single-row
-- mark can also use the plain notif_update_own UPDATE; this avoids N round-trips.
-- Passing null marks all of the caller's unread notifications.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language sql security definer set search_path = public as $$
  with upd as (
    update public.notifications
    set read_at = now()
    where user_id = auth.uid()
      and read_at is null
      and (p_ids is null or id = any (p_ids))
    returning 1
  )
  select coalesce(count(*), 0)::int from upd;
$$;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
