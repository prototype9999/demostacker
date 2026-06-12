-- Reproducibility: capture security config that exists in the live project but was
-- never written as a migration, so a fresh deploy is secure by default. Idempotent —
-- no change to the current live database.

-- ── user_configs: per-user app config (hub event setup, topics) ────────────────
create table if not exists public.user_configs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  config     jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_configs enable row level security;

drop policy if exists users_own_config on public.user_configs;
create policy users_own_config on public.user_configs for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── media storage bucket: public read, per-user write namespaced by user id ─────
insert into storage.buckets (id, name, public)
  values ('media', 'media', true)
  on conflict (id) do nothing;

drop policy if exists "Public read access" on storage.objects;
create policy "Public read access" on storage.objects for select
  using (bucket_id = 'media');

drop policy if exists "Users can upload own files" on storage.objects;
create policy "Users can upload own files" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can update own files" on storage.objects;
create policy "Users can update own files" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can delete own files" on storage.objects;
create policy "Users can delete own files" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
