-- Demo Studio editor upgrade: editor-only step sections + per-step auto-zoom.
-- The `demo_steps.hotspots` JSONB column is unchanged: richer on-screen element
-- objects (discriminated by `type`) serialize into it directly, and legacy objects
-- without a `type` are normalized to a beacon at read time.

alter table public.demos      add column if not exists sections   jsonb default '[]'::jsonb;
alter table public.demo_steps add column if not exists section_id text;
alter table public.demo_steps add column if not exists zoom       jsonb;
