-- User Profile page: add an editable job title and a chosen avatar.
-- `avatar` is a jsonb AvatarDescriptor — see lib/avatars.ts:
--   { "type": "initials" } | { "type": "art", "id": "ocean" } | { "type": "photo", "url": "https://…" }

alter table public.profiles
  add column if not exists title  text,
  add column if not exists avatar jsonb;

-- Column-level grants in 20260612000003 deny table-wide UPDATE for authenticated;
-- extend the allow-list so users can edit their own title + avatar (RLS still
-- restricts the row to auth.uid() = id via profiles_update_self).
grant update (title, avatar) on public.profiles to authenticated;
