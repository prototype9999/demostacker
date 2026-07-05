-- Share gate modes: what a public link asks the viewer for before opening.
--   'none'       — no gate screen at all (fixes the always-shown email ask)
--   'email'      — email required (the old require_email = true behaviour)
--   'name_email' — full name + email required
-- require_email stays and is kept in sync by the app (gate_mode <> 'none') so
-- older clients keep working. Also adds viewer_name to share_events so the
-- name+email gate captures a usable lead identity.

alter table public.shares
  add column if not exists gate_mode text not null default 'none'
    check (gate_mode in ('none','email','name_email'));

-- Existing links that required an email keep requiring it.
update public.shares set gate_mode = 'email' where require_email = true and gate_mode = 'none';

alter table public.share_events
  add column if not exists viewer_name text;

-- ─────────────────────────────────────────────────────────────────────────────
-- get_share_by_token: add gate_mode to the viewer-safe payload. Return shape
-- changes, so drop + recreate (same dance as 20260705000001).
-- ─────────────────────────────────────────────────────────────────────────────
drop function if exists public.get_share_by_token(text);

create function public.get_share_by_token(p_token text)
returns table (
  id             uuid,
  title          text,
  target_kind    text,
  audience       text,
  demo_id        uuid,
  stack_snapshot jsonb,
  brand_snapshot jsonb,
  slug           text,
  require_email  boolean,
  hub_snapshot   jsonb,
  gate_mode      text
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email, s.hub_snapshot, s.gate_mode
  from public.shares s
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
