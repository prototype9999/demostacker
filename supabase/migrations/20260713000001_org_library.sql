-- Org Library: admin-curated folders of org-wide shared content, with a
-- certification workflow. Creators submit their own demos/assets for review;
-- org admins certify (or reject) them into folders; every org member browses
-- folders and rates listed/certified items 1–5 stars.
--
--   org_folders        — admin-managed folders (Marketing, Product, …).
--   org_library_items  — polymorphic rows (library asset XOR demo) with a
--                        4-state machine: pending → listed | certified | rejected.
--   org_item_ratings   — one 1–5★ peer rating per member per item.
--
-- Visibility across owner-only RLS uses the collab_shares.asset_snapshot
-- precedent (20260708000001): each item carries a frozen jsonb `snapshot` of the
-- source row's display metadata, so org members render cards without any read
-- path into the owner-only library_assets row. The certify RPC re-freezes the
-- snapshot from the live source at review time — what the admin approved is
-- exactly what the org sees, and later owner edits don't silently change it.
-- The media-bucket URL inside the snapshot is public and immutable per upload.
--
-- Caveat (accepted): asset_id/demo_id cascade on delete, so an owner deleting
-- the source removes the org item too — honest behavior, since deleteAsset also
-- removes the storage object and the snapshot URL would 404 anyway.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Folders
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.org_folders (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  description     text,
  position        integer not null default 0,          -- admin-managed ordering
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create index if not exists org_folders_org_idx
  on public.org_folders (organization_id, position, name);

alter table public.org_folders enable row level security;

-- Every org member browses the folder list (own-profile subquery pattern,
-- hubs_select_org). Writes are admin-only, always within the caller's own org.
drop policy if exists org_folders_select_org on public.org_folders;
create policy org_folders_select_org on public.org_folders for select
  using (organization_id = (select organization_id from public.profiles where id = auth.uid()));

drop policy if exists org_folders_insert_admin on public.org_folders;
create policy org_folders_insert_admin on public.org_folders for insert
  with check (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (public.is_org_admin() or public.is_superadmin())
  );

drop policy if exists org_folders_update_admin on public.org_folders;
create policy org_folders_update_admin on public.org_folders for update
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (public.is_org_admin() or public.is_superadmin())
  )
  with check (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (public.is_org_admin() or public.is_superadmin())
  );

drop policy if exists org_folders_delete_admin on public.org_folders;
create policy org_folders_delete_admin on public.org_folders for delete
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (public.is_org_admin() or public.is_superadmin())
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Items (polymorphic: library asset XOR demo) + certification state machine
--
--   pending   — creator submitted; visible to submitter + org admins only
--               (folder_id holds the submitter's *suggested* folder).
--   listed    — in a folder, org-visible, not certified (admin added it directly
--               or approved without certifying).
--   certified — org-visible with the Certified shield; eligible for ranking.
--   rejected  — kept for history; visible to submitter + org admins only.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.org_library_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  folder_id       uuid references public.org_folders(id) on delete set null,
  asset_id        uuid references public.library_assets(id) on delete cascade,
  demo_id         uuid references public.demos(id) on delete cascade,
  status          text not null default 'pending'
                    check (status in ('pending','listed','certified','rejected')),
  -- Frozen display metadata. Assets: {type:'video'|'image'|'slides'|'pdf', name,
  -- url, thumb_url, duration, size_bytes, description, tags}. Demos:
  -- {type:'demo', name, share_token, thumb_url, description}.
  snapshot        jsonb not null default '{}'::jsonb,
  note            text,                                 -- submitter's note to reviewers
  review_note     text,                                 -- admin note (e.g. rejection reason)
  submitted_by    uuid not null references auth.users(id) on delete cascade,
  -- Denormalized byline: org members can't read other profiles, so the card's
  -- "Maya K. · SE" line is captured at submission time.
  submitter_name  text,
  submitter_title text,
  reviewed_by     uuid references auth.users(id) on delete set null,
  reviewed_at     timestamptz,
  certified_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint org_item_target_chk check (
    (asset_id is not null and demo_id is null) or
    (demo_id  is not null and asset_id is null)
  )
);

-- One org-library row per source item.
create unique index if not exists org_items_asset_uniq
  on public.org_library_items (asset_id) where asset_id is not null;
create unique index if not exists org_items_demo_uniq
  on public.org_library_items (demo_id) where demo_id is not null;
create index if not exists org_items_org_status_idx
  on public.org_library_items (organization_id, status, created_at desc);
create index if not exists org_items_folder_idx
  on public.org_library_items (folder_id);

alter table public.org_library_items enable row level security;

-- Org members see listed/certified; the submitter always sees their own rows
-- (pending/rejected included); admins see everything in their org (the queue).
drop policy if exists org_items_select on public.org_library_items;
create policy org_items_select on public.org_library_items for select
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (status in ('listed','certified')
         or submitted_by = auth.uid()
         or public.is_org_admin() or public.is_superadmin())
  );

-- Creators submit their OWN asset / published demo as 'pending'. Admins may
-- additionally insert their own items directly as 'listed' ("Add content") —
-- certification itself still only happens through the review RPC below.
drop policy if exists org_items_insert on public.org_library_items;
create policy org_items_insert on public.org_library_items for insert
  with check (
    submitted_by = auth.uid()
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
    and public.can_create()
    and (asset_id is null or exists (
      select 1 from public.library_assets a
      where a.id = asset_id and a.user_id = auth.uid()))
    and (demo_id is null or exists (
      select 1 from public.demos d
      where d.id = demo_id and d.user_id = auth.uid() and d.status = 'published'))
    and (status = 'pending'
         or (status = 'listed' and (public.is_org_admin() or public.is_superadmin())))
  );

-- Submitters may withdraw a pending submission or clear a rejected one (the
-- per-source unique index would otherwise block ever resubmitting a fixed
-- version); admins may remove any org item (e.g. retire stale content).
drop policy if exists org_items_delete on public.org_library_items;
create policy org_items_delete on public.org_library_items for delete
  using (
    organization_id = (select organization_id from public.profiles where id = auth.uid())
    and ((submitted_by = auth.uid() and status in ('pending', 'rejected'))
         or public.is_org_admin() or public.is_superadmin())
  );

-- NO client UPDATE at all — every state transition goes through the
-- org_library_review RPC (hardening pattern from 20260612000003: deny at the
-- grant layer, not just via policies).
revoke update on table public.org_library_items from anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Peer ratings — one 1–5★ per member per item.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.org_item_ratings (
  item_id         uuid not null references public.org_library_items(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  -- Denormalized for the org-wide stats RPC (20260713000002).
  organization_id uuid not null references public.organizations(id) on delete cascade,
  stars           smallint not null check (stars between 1 and 5),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (item_id, user_id)                        -- client upserts on conflict
);

create index if not exists org_ratings_org_idx
  on public.org_item_ratings (organization_id, created_at desc);

alter table public.org_item_ratings enable row level security;

-- Readers only ever see their OWN rating (the filled-in star input); averages
-- come from the aggregate-only stats RPC, so who-rated-what never leaks.
drop policy if exists org_ratings_select_own on public.org_item_ratings;
create policy org_ratings_select_own on public.org_item_ratings for select
  using (user_id = auth.uid());

-- Rate visible org content you didn't submit yourself. The items subquery runs
-- under org_items_select, which already proves org membership; self-rating is
-- blocked server-side, not just in the UI.
drop policy if exists org_ratings_insert_own on public.org_item_ratings;
create policy org_ratings_insert_own on public.org_item_ratings for insert
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.org_library_items i
      where i.id = org_item_ratings.item_id
        and i.organization_id = org_item_ratings.organization_id
        and i.status in ('listed','certified')
        and i.submitted_by <> auth.uid())
  );

drop policy if exists org_ratings_update_own on public.org_item_ratings;
create policy org_ratings_update_own on public.org_item_ratings for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.org_library_items i
      where i.id = org_item_ratings.item_id
        and i.organization_id = org_item_ratings.organization_id
        and i.status in ('listed','certified')
        and i.submitted_by <> auth.uid())
  );

drop policy if exists org_ratings_delete_own on public.org_item_ratings;
create policy org_ratings_delete_own on public.org_item_ratings for delete
  using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Review RPC — the only write path for state transitions (SECURITY DEFINER,
-- modeled on admin_set_user_role: admin-within-own-org re-checked server-side,
-- caller org always re-derived from auth.uid(), never taken from input).
--
--   certify — status → certified, optional folder override, snapshot re-frozen
--             from the live source row (the definer can read the owner-only
--             library_assets row that the reviewing admin cannot).
--   reject  — status → rejected (+ review note for the submitter).
--   list    — status → listed (approve into a folder without certifying).
--   move    — re-file into another folder (admin curation).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.org_library_review(
  p_item   uuid,
  p_action text,
  p_folder uuid default null,
  p_note   text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  itm public.org_library_items%rowtype;
begin
  if not (public.is_org_admin() or public.is_superadmin()) then
    raise exception 'NOT_AUTHORIZED';
  end if;
  if p_note is not null and char_length(p_note) > 2000 then
    raise exception 'NOTE_TOO_LONG';
  end if;

  select * into itm from public.org_library_items
   where id = p_item
     and organization_id = (select organization_id from public.profiles where id = auth.uid());
  if itm.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if p_folder is not null and not exists (
    select 1 from public.org_folders f
    where f.id = p_folder and f.organization_id = itm.organization_id
  ) then
    raise exception 'BAD_FOLDER';
  end if;

  if p_action = 'certify' then
    update public.org_library_items set
      status       = 'certified',
      folder_id    = coalesce(p_folder, folder_id),
      review_note  = coalesce(p_note, review_note),
      reviewed_by  = auth.uid(),
      reviewed_at  = now(),
      certified_at = now(),
      updated_at   = now(),
      snapshot = case
        when itm.asset_id is not null then coalesce((
          select jsonb_build_object(
            'type', a.kind, 'name', a.name, 'url', a.url, 'thumb_url', a.thumb_url,
            'duration', a.duration, 'size_bytes', a.size_bytes,
            'description', a.description, 'tags', a.tags)
          from public.library_assets a where a.id = itm.asset_id), itm.snapshot)
        when itm.demo_id is not null then coalesce((
          select jsonb_build_object(
            'type', 'demo', 'name', d.title, 'share_token', d.share_token,
            'description', d.description)
          from public.demos d where d.id = itm.demo_id), itm.snapshot)
        else itm.snapshot
      end
    where id = p_item;
  elsif p_action = 'reject' then
    update public.org_library_items set
      status = 'rejected', review_note = p_note,
      reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where id = p_item;
  elsif p_action = 'list' then
    update public.org_library_items set
      status = 'listed', folder_id = coalesce(p_folder, folder_id),
      reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where id = p_item;
  elsif p_action = 'move' then
    update public.org_library_items set
      folder_id = p_folder, updated_at = now()
    where id = p_item;
  else
    raise exception 'BAD_ACTION';
  end if;
end; $$;

revoke execute on function public.org_library_review(uuid, text, uuid, text) from public, anon;
grant  execute on function public.org_library_review(uuid, text, uuid, text) to authenticated;
