-- ─────────────────────────────────────────────────────────────────────────────
-- Allow any valid email to start a Cloud free trial.
--
-- Personal mailbox providers (Gmail, Outlook, …) may create a workspace.
-- They still cannot discover or request to join a workspace by email domain,
-- so strangers who share gmail.com never see or join each other's workspaces.
-- Company-domain join requests stay unchanged.
-- ─────────────────────────────────────────────────────────────────────────────

-- Pre-check for the sign-up page. `personal` is informational (optional hint);
-- `workspace` stays false for personal domains because workspace_for_email_domain
-- already ignores them.
create or replace function public.signup_email_status(p_email text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d text := public.email_domain_of(p_email);
begin
  return jsonb_build_object(
    'personal', d is not null and public.is_personal_email_domain(d),
    'workspace', public.workspace_for_email_domain(d) is not null
  );
end;
$$;
grant execute on function public.signup_email_status(text) to anon, authenticated;

-- A signed-in person without a workspace starts their own free trial.
-- Personal addresses are allowed.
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
  if public.email_domain_of(v_email) is null then
    raise exception 'INVALID_EMAIL';
  end if;
  update public.join_requests set status = 'declined', decided_at = coalesce(decided_at, now())
    where user_id = auth.uid() and status = 'pending';
  return public.provision_free_workspace(auth.uid(), v_email, p_company, me.full_name);
end;
$$;
revoke execute on function public.create_my_workspace(text) from public, anon;
grant execute on function public.create_my_workspace(text) to authenticated;

-- Sign-up trigger: free trial accepts any valid email. Join-by-domain still
-- requires a company domain with a matching workspace.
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
    if v_domain is null then
      raise exception 'INVALID_EMAIL';
    end if;

    if v_mode = 'free' then
      perform public.provision_free_workspace(
        new.id, new.email,
        new.raw_user_meta_data->>'company_name',
        new.raw_user_meta_data->>'full_name'
      );
      return new;
    end if;

    -- Personal domains never map to a company workspace, even if a crafted
    -- client asks to join by domain.
    if public.is_personal_email_domain(v_domain) then
      raise exception 'NO_WORKSPACE_FOR_DOMAIN';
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

revoke execute on function public.handle_new_user() from public, anon, authenticated;
