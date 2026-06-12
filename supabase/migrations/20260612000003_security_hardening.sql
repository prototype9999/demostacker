-- Security hardening before broad release.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. profiles: prevent privilege escalation / tenant escape.
-- RLS WITH CHECK only scopes the ROW (auth.uid() = id); it cannot restrict which
-- COLUMNS change. Supabase's default privileges grant `authenticated` table-wide
-- UPDATE, so a user could set is_superadmin / organization_id / role on their own
-- row. Fix with column-level grants: self-service may edit full_name only.
-- ─────────────────────────────────────────────────────────────────────────────
revoke insert, update, delete on public.profiles from anon, authenticated;
grant  update (full_name)      on public.profiles to authenticated;

-- Legitimate admin reassignment (owner is also the `authenticated` role, so the
-- column grant would otherwise block it) goes through a definer RPC that checks
-- the platform-owner flag itself.
create or replace function public.admin_set_user_organization(target_user uuid, target_org uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then
    raise exception 'NOT_AUTHORIZED';
  end if;
  update public.profiles set organization_id = target_org where id = target_user;
end; $$;

revoke execute on function public.admin_set_user_organization(uuid, uuid) from public, anon;
grant  execute on function public.admin_set_user_organization(uuid, uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. leads: stop exposing prospect PII. Anonymous (user_id null) leads were
-- readable by every authenticated user, and inserts were unrestricted. The client
-- never writes leads directly — only the service-role edge function does (which
-- bypasses RLS), so tightening these does not affect lead capture.
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists select_own_leads on public.leads;
create policy select_own_leads on public.leads for select using (auth.uid() = user_id);

drop policy if exists insert_lead on public.leads;
create policy insert_lead on public.leads for insert with check (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. check_company_code: don't leak the organization NAME to anonymous callers
-- (the signup form only needs valid + seat availability).
-- ─────────────────────────────────────────────────────────────────────────────
-- Pin the search_path on the existing updated_at trigger function (linter hygiene).
alter function public.update_updated_at() set search_path = public, pg_temp;

create or replace function public.check_company_code(code text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  org  public.organizations%rowtype;
  used integer;
begin
  select * into org from public.organizations where join_code = code;
  if org.id is null then
    return jsonb_build_object('valid', false);
  end if;
  if org.seat_limit > 0 then
    select count(*) into used from public.profiles where organization_id = org.id;
    if used >= org.seat_limit then
      return jsonb_build_object('valid', true, 'seatsAvailable', false);
    end if;
  end if;
  return jsonb_build_object('valid', true, 'seatsAvailable', true);
end; $$;
