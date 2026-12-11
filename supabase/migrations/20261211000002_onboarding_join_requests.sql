-- ─────────────────────────────────────────────────────────────────────────────
-- Cloud self-serve onboarding
--   1. Work email only: self-serve sign-ups (free trial or join request) must use
--      a company address, not a personal mailbox provider.
--   2. "Ask to join": when a company already has a workspace, a new sign-up from
--      the same email domain can request to join it; a workspace admin approves.
--      A company's workspace is found through its admins' *confirmed* emails, so
--      an unverified sign-up can never claim a domain.
-- Join-code sign-ups and self-hosted installs (self_serve_signup off) are
-- unchanged.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Email helpers ────────────────────────────────────────────────────────────
create or replace function public.email_domain_of(p_email text)
returns text
language sql immutable set search_path = public as $$
  select nullif(lower(split_part(btrim(coalesce(p_email, '')), '@', 2)), '');
$$;

create or replace function public.is_personal_email_domain(p_domain text)
returns boolean
language sql immutable set search_path = public as $$
  select coalesce(lower(btrim(p_domain)), '') = any (array[
    'gmail.com','googlemail.com','outlook.com','hotmail.com','live.com','msn.com',
    'yahoo.com','ymail.com','rocketmail.com','icloud.com','me.com','mac.com','aol.com',
    'proton.me','protonmail.com','pm.me','tutanota.com','tuta.io','fastmail.com','hey.com',
    'zoho.com','gmx.com','gmx.net','gmx.de','web.de','mail.com','mail.ru','yandex.ru',
    'yandex.com','qq.com','163.com','126.com','sina.com',
    'hotmail.co.uk','yahoo.co.uk','btinternet.com','outlook.es','hotmail.es','yahoo.es',
    'hotmail.fr','yahoo.fr','orange.fr','free.fr','laposte.net','sfr.fr','wanadoo.fr',
    'hotmail.it','yahoo.it','libero.it','virgilio.it','tiscali.it',
    'yahoo.co.jp','docomo.ne.jp','ezweb.ne.jp','softbank.ne.jp','i.softbank.jp',
    'naver.com','daum.net','hanmail.net','kakao.com','nate.com'
  ]);
$$;

-- The oldest workspace that has an admin with a confirmed email at this domain.
create or replace function public.workspace_for_email_domain(p_domain text)
returns uuid
language sql stable security definer set search_path = public as $$
  select o.id
  from public.organizations o
  join public.profiles p on p.organization_id = o.id and p.role = 'admin' and not p.disabled
  join auth.users u on u.id = p.id
  where p_domain is not null
    and not public.is_personal_email_domain(p_domain)
    and public.email_domain_of(u.email) = lower(p_domain)
    and u.email_confirmed_at is not null
  order by o.created_at
  limit 1;
$$;
revoke execute on function public.workspace_for_email_domain(text) from public, anon, authenticated;

-- Sign-up pre-check (the trigger stays the authoritative gate). Says only
-- whether the address is personal and whether its company has a workspace —
-- never which one.
create or replace function public.signup_email_status(p_email text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d text := public.email_domain_of(p_email);
begin
  return jsonb_build_object(
    'personal', d is null or public.is_personal_email_domain(d),
    'workspace', public.workspace_for_email_domain(d) is not null
  );
end;
$$;
grant execute on function public.signup_email_status(text) to anon, authenticated;

-- 2. Join requests ────────────────────────────────────────────────────────────
create table if not exists public.join_requests (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null unique references auth.users(id) on delete cascade,
  email           text,
  full_name       text,
  status          text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,
  decided_by      uuid references auth.users(id) on delete set null
);
create index if not exists join_requests_org_pending_idx
  on public.join_requests (organization_id) where status = 'pending';

alter table public.join_requests enable row level security;
-- Reads go through the RPCs below; requesters may see their own row.
drop policy if exists join_requests_select_own on public.join_requests;
create policy join_requests_select_own on public.join_requests
  for select to authenticated using (user_id = auth.uid());

-- Tell the workspace's admins (bell inbox). Called once the requester's email
-- is confirmed, so admins never see unverified addresses.
create or replace function public.notify_join_request(p_request uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.join_requests%rowtype;
begin
  select * into r from public.join_requests where id = p_request and status = 'pending';
  if r.id is null then return; end if;
  insert into public.notifications (user_id, organization_id, type, actor_id, payload)
  select p.id, r.organization_id, 'org_join_request', r.user_id,
         jsonb_build_object('request_id', r.id, 'actor_name', coalesce(r.full_name, r.email), 'email', r.email)
  from public.profiles p
  where p.organization_id = r.organization_id and p.role = 'admin' and not p.disabled;
end;
$$;
revoke execute on function public.notify_join_request(uuid) from public, anon, authenticated;

-- Pending, email-confirmed requests for the caller's workspace (admins only).
create or replace function public.list_join_requests()
returns table (id uuid, email text, full_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.email, r.full_name, r.created_at
  from public.join_requests r
  join auth.users u on u.id = r.user_id
  where r.status = 'pending'
    and u.email_confirmed_at is not null
    and r.organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (public.is_org_admin() or public.is_superadmin())
  order by r.created_at;
$$;
grant execute on function public.list_join_requests() to authenticated;

-- Approve (adds the person as a viewer, within the seat limit) or decline.
create or replace function public.decide_join_request(p_request uuid, p_approve boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r    public.join_requests%rowtype;
  org  public.organizations%rowtype;
  used integer;
begin
  select * into r from public.join_requests where id = p_request for update;
  if r.id is null or r.status <> 'pending' then
    raise exception 'REQUEST_NOT_PENDING';
  end if;
  if not (public.is_superadmin() or (
    public.is_org_admin()
    and r.organization_id = (select organization_id from public.profiles where id = auth.uid())
  )) then
    raise exception 'NOT_ALLOWED';
  end if;

  if p_approve then
    select * into org from public.organizations where id = r.organization_id;
    if org.seat_limit > 0 then
      select count(*) into used from public.profiles where organization_id = org.id;
      if used >= org.seat_limit then
        raise exception 'ORG_SEATS_FULL';
      end if;
    end if;
    update public.profiles set organization_id = r.organization_id
      where id = r.user_id and organization_id is null;
  end if;

  update public.join_requests
    set status = case when p_approve then 'approved' else 'declined' end,
        decided_at = now(),
        decided_by = auth.uid()
    where id = r.id;

  update public.notifications set read_at = coalesce(read_at, now())
    where type = 'org_join_request' and payload->>'request_id' = r.id::text;
end;
$$;
grant execute on function public.decide_join_request(uuid, boolean) to authenticated;

-- The caller's own request, for the "waiting for approval" screen.
create or replace function public.my_join_request()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', r.status, 'organization_name', o.name, 'created_at', r.created_at)
  from public.join_requests r
  join public.organizations o on o.id = r.organization_id
  where r.user_id = auth.uid();
$$;
grant execute on function public.my_join_request() to authenticated;

-- 3. Workspace provisioning ───────────────────────────────────────────────────
-- Shared by the free sign-up branch and create_my_workspace(): a new workspace
-- on the free trial with the given user as its admin.
create or replace function public.provision_free_workspace(
  p_user uuid, p_email text, p_company text, p_full_name text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  settings public.app_settings%rowtype;
  org_name text;
  code     text;
  org_id   uuid;
begin
  select * into settings from public.app_settings where id;
  org_name := nullif(btrim(coalesce(p_company, '')), '');
  if org_name is null then
    org_name := coalesce(public.email_domain_of(p_email), 'My workspace');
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
  returning id into org_id;

  insert into public.profiles (id, organization_id, email, full_name, company_name, role)
  values (p_user, org_id, p_email, nullif(p_full_name, ''), nullif(btrim(coalesce(p_company, '')), ''), 'admin')
  on conflict (id) do update
    set organization_id = excluded.organization_id,
        role = 'admin',
        company_name = coalesce(excluded.company_name, public.profiles.company_name);
  return org_id;
end;
$$;
revoke execute on function public.provision_free_workspace(uuid, text, text, text) from public, anon, authenticated;

-- A signed-in person without a workspace (request declined, or they changed
-- their mind) starts their own free trial workspace.
create or replace function public.create_my_workspace(p_company text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me      public.profiles%rowtype;
  v_email text;
begin
  if not coalesce((select self_serve_signup from public.app_settings where id), false) then
    raise exception 'FREE_SIGNUP_DISABLED';
  end if;
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.organization_id is not null then
    raise exception 'ALREADY_IN_WORKSPACE';
  end if;
  select u.email into v_email from auth.users u where u.id = auth.uid();
  if public.is_personal_email_domain(public.email_domain_of(v_email)) then
    raise exception 'PERSONAL_EMAIL_DOMAIN';
  end if;
  update public.join_requests set status = 'declined', decided_at = coalesce(decided_at, now())
    where user_id = auth.uid() and status = 'pending';
  return public.provision_free_workspace(auth.uid(), v_email, p_company, me.full_name);
end;
$$;
grant execute on function public.create_my_workspace(text) to authenticated;

-- 4. Sign-up trigger ──────────────────────────────────────────────────────────
-- The company-code branch is unchanged from 20261210000001.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  org      public.organizations%rowtype;
  used     integer;
  v_mode   text := coalesce(new.raw_user_meta_data->>'signup_mode', '');
  v_domain text := public.email_domain_of(new.email);
  target   uuid;
  req_id   uuid;
begin
  if v_mode in ('free', 'join_request') then
    if not coalesce((select self_serve_signup from public.app_settings where id), false) then
      raise exception 'FREE_SIGNUP_DISABLED';
    end if;
    if v_domain is null or public.is_personal_email_domain(v_domain) then
      raise exception 'PERSONAL_EMAIL_DOMAIN';
    end if;

    if v_mode = 'free' then
      perform public.provision_free_workspace(
        new.id, new.email,
        new.raw_user_meta_data->>'company_name',
        new.raw_user_meta_data->>'full_name'
      );
      return new;
    end if;

    target := public.workspace_for_email_domain(v_domain);
    if target is null then
      raise exception 'NO_WORKSPACE_FOR_DOMAIN';
    end if;
    -- No workspace until an admin approves; role is the usual default (viewer).
    insert into public.profiles (id, organization_id, email, full_name, company_name)
    values (
      new.id, null, new.email,
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'company_name', '')
    );
    insert into public.join_requests (organization_id, user_id, email, full_name)
    values (target, new.id, new.email, nullif(new.raw_user_meta_data->>'full_name', ''))
    returning id into req_id;
    if new.email_confirmed_at is not null then
      perform public.notify_join_request(req_id);
    end if;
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

-- Notify admins when a requester confirms their email.
create or replace function public.handle_user_email_confirmed()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req uuid;
begin
  select id into req from public.join_requests where user_id = new.id and status = 'pending';
  if req is not null then
    perform public.notify_join_request(req);
  end if;
  return new;
end;
$$;
revoke execute on function public.handle_user_email_confirmed() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_user_email_confirmed();
