-- User Profile "Meet me" tab: a personal booking link (Calendly / HubSpot /
-- Google appointment URL). Stored only for now — not yet surfaced on shared demos.

alter table public.profiles
  add column if not exists calendar_link text;

-- Column-level grants in 20260612000003 deny table-wide UPDATE for authenticated;
-- extend the allow-list so users can edit their own booking link (RLS still
-- restricts the row to auth.uid() = id via profiles_update_self).
grant update (calendar_link) on public.profiles to authenticated;
