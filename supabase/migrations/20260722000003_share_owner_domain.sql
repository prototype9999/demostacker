-- Split the creator's own email domain out of the gate allowlist. It still
-- silently passes validation (the owner and colleagues can open their own
-- links) but is never shown to viewers — the gate error must only name the
-- domains the creator explicitly entered, so leads can't learn the creator's
-- domain and fabricate a passing email with it.

alter table public.shares
  add column if not exists owner_email_domain text;

-- Rows saved under the old scheme have the owner domain baked into the array:
-- derive it from auth.users, move it to the new column, and drop it from the
-- visible list. Restriction stays active only while the typed list is non-empty.
update public.shares s
set owner_email_domain    = lower(split_part(u.email, '@', 2)),
    allowed_email_domains = array_remove(s.allowed_email_domains, lower(split_part(u.email, '@', 2)))
from auth.users u
where u.id = s.user_id
  and s.allowed_email_domains is not null;

update public.shares set allowed_email_domains = null where allowed_email_domains = '{}';

-- ─────────────────────────────────────────────────────────────────────────────
-- get_share_by_token: add owner_email_domain to the viewer-safe payload.
-- Return shape changes, so drop + recreate (same dance as 20260722000002).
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
  owner_email_domain    text
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email, s.hub_snapshot, s.gate_mode,
         s.allowed_email_domains, s.owner_email_domain
  from public.shares s
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
