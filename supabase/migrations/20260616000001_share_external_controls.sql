-- External share controls (Phase 2): a readable custom link (slug), an expiry
-- date, and a require-email gate. Email verification doubles as the access
-- control for public links (no password scheme). Extends the token-resolution
-- RPCs (20260613000001_create_shares.sql / 20260613000003_shares_token_rpc.sql)
-- to honor the slug + expiry and to surface require_email to the viewer.

alter table public.shares
  add column if not exists slug          text,
  add column if not exists expires_at    timestamptz,
  add column if not exists require_email  boolean not null default false;

-- Readable slugs are globally unique (they share the /s/?token= namespace with
-- share_token, so they must not collide).
create unique index if not exists shares_slug_key on public.shares (slug);

-- ─────────────────────────────────────────────────────────────────────────────
-- get_share_by_token: resolve an ACTIVE, non-expired share by its share_token OR
-- its custom slug. Adds slug + require_email to the viewer-safe payload. Return
-- shape changes, so drop + recreate.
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
  require_email  boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email
  from public.shares s
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- get_recipient_by_token: also reject expired shares (return shape unchanged).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.get_recipient_by_token(p_token text)
returns table (recipient_id uuid, share_token text, email text, recipient_name text)
language sql
security definer
set search_path = public
as $$
  select r.id, s.share_token, r.email, r.name
  from public.share_recipients r
  join public.shares s on s.id = r.share_id
  where r.recipient_token = p_token
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_recipient_by_token(text) to anon, authenticated;
