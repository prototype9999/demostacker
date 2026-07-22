-- Allowed email domains on the share lead-capture gate: when set, the viewer's
-- email must be on one of these domains (or a subdomain) to pass the gate.
-- Null / empty array = any domain (existing behaviour). The Share dialog
-- auto-appends the owner's own email domain whenever the list is non-empty;
-- values are normalized client-side (lowercase, no leading '@').

alter table public.shares
  add column if not exists allowed_email_domains text[];

-- ─────────────────────────────────────────────────────────────────────────────
-- get_share_by_token: add allowed_email_domains to the viewer-safe payload.
-- Return shape changes, so drop + recreate (same dance as 20260705000002).
-- ─────────────────────────────────────────────────────────────────────────────
drop function if exists public.get_share_by_token(text);

create function public.get_share_by_token(p_token text)
returns table (
  id                    uuid,
  title                 text,
  target_kind           text,
  audience              text,
  demo_id               uuid,
  stack_snapshot        jsonb,
  brand_snapshot        jsonb,
  slug                  text,
  require_email         boolean,
  hub_snapshot          jsonb,
  gate_mode             text,
  allowed_email_domains text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email, s.hub_snapshot, s.gate_mode,
         s.allowed_email_domains
  from public.shares s
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
