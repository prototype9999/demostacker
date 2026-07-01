-- Personal Library: user-uploaded assets (videos, images, slide decks, PDFs) that
-- surface in the "My assets" tab and can be reused across demos. The files live in
-- the public `media` storage bucket under <user>/library/<id>.<ext>; only the
-- metadata lives here. Personal space — own-only RLS, no public-read (unlike demos).

create extension if not exists pgcrypto;

create table if not exists public.library_assets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  kind        text not null,                                   -- 'video' | 'image' | 'slides' | 'pdf'
  url         text not null,                                   -- public media-bucket URL
  mime        text,
  size_bytes  bigint,
  width       integer,                                         -- images / video
  height      integer,
  duration    numeric,                                         -- video seconds
  tags        jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists library_assets_user_created_idx
  on public.library_assets (user_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security — owners get full control; nothing is publicly readable.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.library_assets enable row level security;

create policy "library_assets_select_own"
  on public.library_assets for select using (auth.uid() = user_id);
create policy "library_assets_insert_own"
  on public.library_assets for insert with check (auth.uid() = user_id);
create policy "library_assets_update_own"
  on public.library_assets for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "library_assets_delete_own"
  on public.library_assets for delete using (auth.uid() = user_id);
