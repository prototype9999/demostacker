-- Security hardening for shares: the original `shares_public_read_active` policy
-- (USING status = 'active', all roles) let ANY anon/authenticated user read every
-- active share across tenants — titles, stack_snapshot/brand_snapshot payloads,
-- demo_id, user_id. The recipient page only ever needs a single share resolved by
-- its unguessable token, so replace the broad SELECT policy with a token-gated
-- SECURITY DEFINER RPC (mirrors get_recipient_by_token). Owners keep direct read
-- via shares_select_own.

drop policy if exists "shares_public_read_active" on public.shares;

create or replace function public.get_share_by_token(p_token text)
returns table (
  id             uuid,
  title          text,
  target_kind    text,
  audience       text,
  demo_id        uuid,
  stack_snapshot jsonb,
  brand_snapshot jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot, s.brand_snapshot
  from public.shares s
  where s.share_token = p_token and s.status = 'active'
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
