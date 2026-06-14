-- Brand profiles: private to the creator by default, with an opt-in "share with
-- my organization" flag. Replaces the org-wide-read (+ superadmin-all) policy with
-- per-creator ownership plus read access to org-mates' explicitly-shared profiles.

alter table public.brand_profiles add column if not exists shared boolean not null default false;

drop policy if exists "brand_select_own_org" on public.brand_profiles;
drop policy if exists "brand_write_own_org"  on public.brand_profiles;

-- Read: your own profiles, plus org-mates' profiles they chose to share.
create policy "brand_select_own_or_shared"
  on public.brand_profiles for select
  using (
    created_by = auth.uid()
    or (shared = true and organization_id = (select organization_id from public.profiles where id = auth.uid()))
  );

-- Write: only the creator (and only within their own org). Shared profiles from
-- others are therefore read-only.
create policy "brand_write_own"
  on public.brand_profiles for all
  using (created_by = auth.uid())
  with check (
    created_by = auth.uid()
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
  );
