-- Share activity analytics: item-level tracking, first-open alerts, realtime bell.
--   * share_events learns WHICH hub item an event belongs to (item_id/item_title)
--     plus a small jsonb payload (device/referrer/tz on open, video pct, etc.) so
--     the Analytics page can rank content by attention and replay a visit
--     step-by-step. Anon-insert RLS (events_insert_anon) already covers new columns.
--   * shares.notify_on_first_open — per-share switch for the "first open" alert
--     (in-app notification + email via the notify-first-open edge function).
--   * notifications.organization_id becomes nullable: first-open alerts target
--     individual share owners, who may not belong to an organization.
--   * notifications joins the supabase_realtime publication so the bell updates
--     instantly (the 45s poll in notifications-context stays as the fallback).

alter table public.share_events
  add column if not exists item_id    text,
  add column if not exists item_title text,
  add column if not exists meta       jsonb;

create index if not exists share_events_item_idx
  on public.share_events (share_id, item_id) where item_id is not null;

alter table public.shares
  add column if not exists notify_on_first_open boolean not null default true;

alter table public.notifications alter column organization_id drop not null;

-- Guarded: the publication may not exist on local/mock stacks.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
