-- Video Mix: source recordings live on the demo as an `assets` array so a demo can
-- hold several uploaded videos (and keep them across reloads before any steps are
-- cut from them). Each asset is { id, url, name?, duration?, width?, height?,
-- createdAt? }; steps reference an asset via demo_steps.clip.src. Additive — every
-- existing demo defaults to an empty list.
alter table public.demos
  add column if not exists assets jsonb not null default '[]'::jsonb;
