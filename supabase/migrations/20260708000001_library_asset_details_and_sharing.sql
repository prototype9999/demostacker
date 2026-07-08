-- Library asset details & internal sharing.
--
-- 1. library_assets grows a free-form description (searchable alongside name and
--    tags) and a thumb_url — the public URL of an auto-captured JPEG cover that
--    the client extracts from video uploads (best-effort; null when the browser
--    couldn't decode the file).
-- 2. collab_shares learns a 'library_asset' target kind. Like stacks, an asset
--    share carries a frozen snapshot of the LibraryAsset row rather than a live
--    reference: library_assets stays owner-only under RLS, and the file bytes are
--    already reachable through the public media-bucket URL inside the snapshot.

alter table public.library_assets
  add column if not exists description text,
  add column if not exists thumb_url   text;

alter table public.collab_shares
  add column if not exists asset_snapshot jsonb;

-- Recreate the target check with the new branch (pattern: 20260705000001).
alter table public.collab_shares drop constraint if exists collab_target_chk;
alter table public.collab_shares add constraint collab_target_chk check (
  (target_kind = 'demo'          and demo_id is not null          and stack_snapshot is null and brand_profile_id is null and hub_id is null and asset_snapshot is null) or
  (target_kind = 'stack'         and stack_snapshot is not null   and demo_id is null        and brand_profile_id is null and hub_id is null and asset_snapshot is null) or
  (target_kind = 'brand'         and brand_profile_id is not null and demo_id is null        and stack_snapshot is null   and hub_id is null and asset_snapshot is null) or
  (target_kind = 'hub'           and hub_id is not null           and demo_id is null        and stack_snapshot is null   and brand_profile_id is null and asset_snapshot is null) or
  (target_kind = 'library_asset' and asset_snapshot is not null   and demo_id is null        and stack_snapshot is null   and brand_profile_id is null and hub_id is null)
);

-- No RLS changes: library_assets_update_own already covers the new columns, and
-- the collab_shares policies are target-kind agnostic.
