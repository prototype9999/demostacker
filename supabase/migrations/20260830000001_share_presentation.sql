-- Presentation mode for stack hub shares — the "event booth" public link.
--
-- When set, the /s link opens on the branded landing (attract) screen with an
-- always-visible Landing / Demos / ROI navigation, instead of dropping the
-- viewer straight into the stack player. Shape: `{ "roi": boolean }` — `roi`
-- adds the public ROI Calculator view and is only stamped by the Share dialog
-- when the owner's organization has the `calculator` feature. Null = a normal
-- share link (existing behaviour). Lives on the share row (not the frozen
-- hub_snapshot) so the dialog's re-freeze of the snapshot can never clear it.

alter table public.shares
  add column if not exists presentation jsonb;

-- ─────────────────────────────────────────────────────────────────────────────
-- get_share_by_token: add presentation to the viewer-safe payload.
-- Return shape changes, so drop + recreate (same dance as 20260722000003).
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
  allowed_email_domains text[],
  owner_email_domain    text,
  presentation          jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email, s.hub_snapshot, s.gate_mode,
         s.allowed_email_domains, s.owner_email_domain, s.presentation
  from public.shares s
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
