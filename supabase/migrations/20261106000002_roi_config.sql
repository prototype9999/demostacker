-- Per-organization ROI calculator settings. The calculator page reads this
-- jsonb and falls back to built-in defaults when it is empty. Direct writes
-- to organizations stay superadmin-only; org admins save through the RPC.

alter table public.organizations
  add column if not exists roi_config jsonb not null default '{}'::jsonb;

create or replace function public.org_set_roi_config(config jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  caller_org uuid;
begin
  if not (public.is_org_admin() or public.is_superadmin()) then
    raise exception 'NOT_AUTHORIZED';
  end if;
  if config is null or jsonb_typeof(config) <> 'object' then
    raise exception 'BAD_CONFIG';
  end if;
  if length(config::text) > 8000 then
    raise exception 'TOO_LARGE';
  end if;

  select organization_id into caller_org from public.profiles where id = auth.uid();
  if caller_org is null then
    raise exception 'NO_ORG';
  end if;

  update public.organizations set roi_config = config where id = caller_org;
end; $$;
revoke execute on function public.org_set_roi_config(jsonb) from public, anon;
grant  execute on function public.org_set_roi_config(jsonb) to authenticated;

-- Public booth shares need the owner's calculator settings without a login.
-- Only an active, unexpired booth share that actually offers the ROI button
-- can read them. The payload is marketing copy and rates, not member data.
create or replace function public.roi_config_for_share(token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  share public.shares%rowtype;
  cfg jsonb;
begin
  if token is null or token !~ '^[A-Za-z0-9_-]{1,80}$' then
    return '{}'::jsonb;
  end if;

  select * into share from public.shares
  where share_token = token or slug = token
  limit 1;

  if share.id is null
     or share.status <> 'active'
     or share.target_kind <> 'hub'
     or (share.expires_at is not null and share.expires_at <= now())
     or coalesce(share.hub_snapshot #>> '{layout}', '') <> 'booth'
  then
    return '{}'::jsonb;
  end if;

  if not exists (
    select 1
    from jsonb_array_elements(coalesce(share.hub_snapshot #> '{content,buttons}', '[]'::jsonb)) b
    where b->>'target' = 'roi'
  ) then
    return '{}'::jsonb;
  end if;

  select o.roi_config into cfg
  from public.profiles p
  join public.organizations o on o.id = p.organization_id
  where p.id = share.user_id;

  return coalesce(cfg, '{}'::jsonb);
end; $$;
revoke execute on function public.roi_config_for_share(text) from public;
grant  execute on function public.roi_config_for_share(text) to anon, authenticated;
