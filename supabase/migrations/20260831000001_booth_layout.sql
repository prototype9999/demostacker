-- Booth Mode as a first-class hub layout + per-user Booth View tab preference.

-- 1) Widen hubs.layout to accept 'booth'. The original inline check is
--    auto-named hubs_layout_check; same drop + re-add dance as
--    20260721000001_hub_qa_template.sql did for the template check.
alter table public.hubs drop constraint if exists hubs_layout_check;
alter table public.hubs add constraint hubs_layout_check
  check (layout in ('stack', 'collection', 'booth'));

-- The hubs_one_booth_per_user partial unique index (20260827000001) is
-- layout-agnostic, so booth-layout hubs share the same "one live booth per
-- user" invariant with legacy booth-enabled stacks — no index change needed.

-- 2) "Show Booth View in my main menu" — a per-user preference edited from the
--    booth hub editor. profiles SELECT is table-wide; writes need the explicit
--    column grant alongside the row policy (same as 20260713000003).
alter table public.profiles
  add column if not exists show_booth_tab boolean not null default true;
grant update (show_booth_tab) on public.profiles to authenticated;
