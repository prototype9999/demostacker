-- Freemium for DemoStacker Cloud: self-serve signup → 14-day trial → Free forever.
--
--   plan = 'unlimited' (DEFAULT) — every existing org, every self-hosted / forked
--                                  install, every org created by a company code or
--                                  by the platform owner. No limits, ever.
--   plan = 'free'                — created ONLY by the Cloud self-serve signup path.
--                                  Effective plan is 'trial' until trial_ends_at,
--                                  then 'free'.
--   plan = 'paid'                — set by the Stripe webhook after checkout.
--
-- Effective plan is derived from the clock (org_effective_plan), so nothing has to
-- run on day 14 to downgrade a trial.
--
-- Limits for trial / free orgs:
--   * at most N hubs (default 1) shared EXTERNALLY (active public `shares` rows
--     with target_kind = 'hub'); more links to the SAME hub are fine. Enforced by
--     a trigger so the client can't bypass it.
--   * free (post-trial) hubs render a "Powered by DemoStacker" footer — exposed to
--     the anon viewer via get_share_by_token.branding_required.
--   * AI Assist is entitled on trial + paid.
--
-- Self-serve signup is OFF unless app_settings.self_serve_signup is true, which only
-- the Cloud project sets. Without it, a crafted auth.signUp on a self-hosted
-- instance can't mint organizations.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Columns
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.organizations
  add column if not exists plan text not null default 'unlimited',
  add column if not exists trial_ends_at timestamptz;

alter table public.organizations drop constraint if exists organizations_plan_check;
alter table public.organizations add constraint organizations_plan_check
  check (plan in ('unlimited', 'free', 'paid'));

comment on column public.organizations.plan is
  'unlimited (default: self-host / legacy / enterprise) | free (Cloud self-serve) | paid (Stripe)';
comment on column public.organizations.trial_ends_at is
  'Cloud self-serve trial end. While in the future, a free org has trial entitlements.';

-- Orgs that already pay keep paying status under the new column.
update public.organizations
   set plan = 'paid'
 where plan = 'unlimited'
   and stripe_subscription_id is not null
   and subscription_status in ('active', 'trialing', 'past_due');

-- Share status gains 'paused' (extra hub links parked on downgrade; never deleted).
comment on column public.shares.status is 'active | revoked | paused';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Platform settings (single row). RLS on, superadmin-only; read through RPCs.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.app_settings (
  id                     boolean primary key default true check (id),
  self_serve_signup      boolean not null default false,
  free_trial_days        integer not null default 14 check (free_trial_days >= 0),
  free_seat_limit        integer not null default 3  check (free_seat_limit >= 0),
  free_shared_hub_limit  integer not null default 1  check (free_shared_hub_limit >= 0)
);
insert into public.app_settings (id) values (true) on conflict (id) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists app_settings_superadmin_all on public.app_settings;
create policy app_settings_superadmin_all on public.app_settings for all
  using (public.is_superadmin()) with check (public.is_superadmin());

-- Anon-callable: does this deployment accept no-code self-serve signups?
create or replace function public.free_signup_enabled()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select self_serve_signup from public.app_settings where id), false);
$$;
grant execute on function public.free_signup_enabled() to anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Effective plan
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.org_effective_plan(p_org uuid)
returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when o.plan = 'unlimited' then 'unlimited'
      when o.plan = 'paid'
           and coalesce(o.subscription_status, 'none') in ('active', 'trialing', 'past_due')
        then 'paid'
      when o.trial_ends_at is not null and o.trial_ends_at > now() then 'trial'
      else 'free'
    end
    from public.organizations o where o.id = p_org
  ), 'unlimited');
$$;
revoke execute on function public.org_effective_plan(uuid) from public, anon;
grant  execute on function public.org_effective_plan(uuid) to authenticated;

-- Distinct hubs an org currently shares externally (active, unexpired hub links).
create or replace function public.org_shared_hub_count(p_org uuid, p_exclude_hub uuid default null)
returns integer
language sql stable security definer set search_path = public as $$
  select count(distinct s.hub_id)::int
  from public.shares s
  join public.profiles p on p.id = s.user_id
  where p.organization_id = p_org
    and s.target_kind = 'hub'
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
    and s.hub_id is not null
    and (p_exclude_hub is null or s.hub_id <> p_exclude_hub);
$$;
revoke execute on function public.org_shared_hub_count(uuid, uuid) from public, anon, authenticated;

-- Client entitlements for the caller's own org.
create or replace function public.my_entitlements()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  caller_org uuid;
  eff        text;
  ends       timestamptz;
  hub_limit  integer;
begin
  select organization_id into caller_org from public.profiles where id = auth.uid();
  eff := public.org_effective_plan(caller_org);
  select trial_ends_at into ends from public.organizations where id = caller_org;
  select free_shared_hub_limit into hub_limit from public.app_settings where id;

  return jsonb_build_object(
    'plan', eff,
    'trial_ends_at', ends,
    'shared_hub_limit', case when eff in ('trial', 'free') then coalesce(hub_limit, 1) else null end,
    'shared_hubs_used', case when caller_org is null then 0 else public.org_shared_hub_count(caller_org) end,
    'ai', eff in ('trial', 'paid'),
    'branding_required', eff = 'free'
  );
end; $$;
revoke execute on function public.my_entitlements() from public, anon;
grant  execute on function public.my_entitlements() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Enforce the externally-shared hub limit
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.enforce_shared_hub_limit()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  owner_org uuid;
  eff       text;
  hub_limit integer;
begin
  if new.target_kind <> 'hub' or new.status <> 'active' or new.hub_id is null then
    return new;
  end if;
  -- Status unchanged on an already-active row (e.g. snapshot refresh): allow.
  if tg_op = 'UPDATE' and old.status = 'active' and old.hub_id is not distinct from new.hub_id then
    return new;
  end if;

  select organization_id into owner_org from public.profiles where id = new.user_id;
  if owner_org is null then
    return new;
  end if;

  eff := public.org_effective_plan(owner_org);
  if eff not in ('trial', 'free') then
    return new;
  end if;

  select free_shared_hub_limit into hub_limit from public.app_settings where id;
  hub_limit := coalesce(hub_limit, 1);

  -- Another link to a hub already shared is fine: count OTHER hubs only.
  if public.org_shared_hub_count(owner_org, new.hub_id) >= hub_limit then
    raise exception 'PLAN_HUB_LIMIT' using errcode = 'P0001',
      hint = 'Upgrade to DemoStacker Cloud to share more hubs externally.';
  end if;
  return new;
end; $$;

drop trigger if exists shares_enforce_hub_limit on public.shares;
create trigger shares_enforce_hub_limit
  before insert or update of status, hub_id on public.shares
  for each row execute function public.enforce_shared_hub_limit();

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Self-serve signup branch in handle_new_user
--    The company-code branch is unchanged from 20260612000006.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  org      public.organizations%rowtype;
  used     integer;
  settings public.app_settings%rowtype;
  org_name text;
  code     text;
begin
  if coalesce(new.raw_user_meta_data->>'signup_mode', '') = 'free' then
    select * into settings from public.app_settings where id;
    if not coalesce(settings.self_serve_signup, false) then
      raise exception 'FREE_SIGNUP_DISABLED';
    end if;

    org_name := nullif(btrim(coalesce(new.raw_user_meta_data->>'company_name', '')), '');
    if org_name is null then
      org_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 2), ''), 'My workspace');
    end if;

    -- Unique, human-typable join code so the admin can invite teammates.
    loop
      -- md5/random are core built-ins (pgcrypto may live outside search_path).
      code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
      exit when not exists (select 1 from public.organizations where join_code = code);
    end loop;

    insert into public.organizations (name, join_code, features, seat_limit, plan, trial_ends_at)
    values (
      left(org_name, 120),
      code,
      '{}'::jsonb,
      coalesce(settings.free_seat_limit, 3),
      'free',
      now() + make_interval(days => coalesce(settings.free_trial_days, 14))
    )
    returning * into org;

    insert into public.profiles (id, organization_id, email, full_name, company_name, role)
    values (
      new.id,
      org.id,
      new.email,
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'company_name', ''),
      'admin'
    );
    return new;
  end if;

  select * into org from public.organizations
    where join_code = nullif(new.raw_user_meta_data->>'company_code', '');

  if org.id is null then
    raise exception 'INVALID_COMPANY_CODE';
  end if;

  if org.seat_limit > 0 then
    select count(*) into used from public.profiles where organization_id = org.id;
    if used >= org.seat_limit then
      raise exception 'ORG_SEATS_FULL';
    end if;
  end if;

  insert into public.profiles (id, organization_id, email, full_name, company_name)
  values (
    new.id,
    org.id,
    new.email,
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'company_name', '')
  );
  return new;
end; $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. get_share_by_token: expose branding_required to the anon viewer.
--    Return shape changes → drop + recreate (same as 20260722000003).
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
  branding_required     boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.target_kind, s.audience, s.demo_id, s.stack_snapshot,
         s.brand_snapshot, s.slug, s.require_email, s.hub_snapshot, s.gate_mode,
         s.allowed_email_domains, s.owner_email_domain,
         public.org_effective_plan(p.organization_id) = 'free' as branding_required
  from public.shares s
  left join public.profiles p on p.id = s.user_id
  where (s.share_token = p_token or s.slug = p_token)
    and s.status = 'active'
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

grant execute on function public.get_share_by_token(text) to anon, authenticated;
