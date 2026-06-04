-- Demo Studio: interactive screenshot click-through demos.
-- Screenshots live in the public `media` storage bucket under demos/<user>/<demo>/<step>.jpg;
-- only the metadata (steps, hotspots, captions) is stored here.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- demos
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.demos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'Untitled demo',
  description text,
  status      text not null default 'draft',                         -- 'draft' | 'published'
  share_token text unique not null default encode(gen_random_bytes(12), 'hex'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- demo_steps  (ordered screenshots + hotspots)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.demo_steps (
  id           uuid primary key default gen_random_uuid(),
  demo_id      uuid not null references public.demos(id) on delete cascade,
  position     integer not null default 0,                           -- step ordering
  image_url    text not null,                                        -- public media-bucket URL
  image_width  integer,                                              -- natural px (for hotspot normalization)
  image_height integer,
  title        text,
  caption      text,
  hotspots     jsonb not null default '[]'::jsonb,                   -- [{x,y,w,h (0..1), label, tooltip}]
  ai_meta      jsonb,                                                -- Phase 2: raw Claude suggestions
  created_at   timestamptz not null default now()
);

create index if not exists demo_steps_demo_id_position_idx
  on public.demo_steps (demo_id, position);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.demos      enable row level security;
alter table public.demo_steps enable row level security;

-- demos: owners get full control; anyone may read PUBLISHED demos (OR'd selects).
create policy "demos_select_own"
  on public.demos for select using (auth.uid() = user_id);
create policy "demos_public_read_published"
  on public.demos for select using (status = 'published');
create policy "demos_insert_own"
  on public.demos for insert with check (auth.uid() = user_id);
create policy "demos_update_own"
  on public.demos for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "demos_delete_own"
  on public.demos for delete using (auth.uid() = user_id);

-- demo_steps: owners read/write steps of their demos; anyone reads steps of published demos.
create policy "demo_steps_select_own"
  on public.demo_steps for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
create policy "demo_steps_public_read"
  on public.demo_steps for select
  using (exists (select 1 from public.demos d where d.id = demo_id and d.status = 'published'));
create policy "demo_steps_write_own"
  on public.demo_steps for all
  using (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.demos d where d.id = demo_id and d.user_id = auth.uid()));
