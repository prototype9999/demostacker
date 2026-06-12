-- Performance hardening before large user influx.
-- 1. Replace auth.uid() with (select auth.uid()) in all RLS policies so Postgres
--    evaluates the session claim once per query instead of once per row.
-- 2. Add missing indexes on foreign keys identified by the Supabase advisor.

-- ─────────────────────────────────────────────────────────────────────────────
-- Missing FK indexes
-- ─────────────────────────────────────────────────────────────────────────────
create index if not exists demos_user_id_idx  on public.demos  (user_id);
create index if not exists leads_user_id_idx  on public.leads  (user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- leads  (drop & recreate to change USING / WITH CHECK expressions)
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists delete_own_leads  on public.leads;
drop policy if exists select_own_leads  on public.leads;
drop policy if exists insert_lead       on public.leads;

create policy delete_own_leads on public.leads for delete
  using ((select auth.uid()) = user_id);

create policy select_own_leads on public.leads for select
  using ((select auth.uid()) = user_id);

create policy insert_lead on public.leads for insert
  with check ((select auth.uid()) = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- demos
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists demos_select_own  on public.demos;
drop policy if exists demos_insert_own  on public.demos;
drop policy if exists demos_update_own  on public.demos;
drop policy if exists demos_delete_own  on public.demos;

create policy demos_select_own on public.demos for select
  using ((select auth.uid()) = user_id);
create policy demos_insert_own on public.demos for insert
  with check ((select auth.uid()) = user_id);
create policy demos_update_own on public.demos for update
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy demos_delete_own on public.demos for delete
  using ((select auth.uid()) = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- demo_steps
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists demo_steps_select_own on public.demo_steps;
drop policy if exists demo_steps_write_own  on public.demo_steps;

create policy demo_steps_select_own on public.demo_steps for select
  using (exists (
    select 1 from public.demos d
    where d.id = demo_id and d.user_id = (select auth.uid())
  ));

create policy demo_steps_write_own on public.demo_steps for all
  using (exists (
    select 1 from public.demos d
    where d.id = demo_id and d.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.demos d
    where d.id = demo_id and d.user_id = (select auth.uid())
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- profiles
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists profiles_select_self on public.profiles;
drop policy if exists profiles_update_self on public.profiles;

create policy profiles_select_self on public.profiles for select
  using ((select auth.uid()) = id);
create policy profiles_update_self on public.profiles for update
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- ─────────────────────────────────────────────────────────────────────────────
-- organizations
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists orgs_select_member on public.organizations;

create policy orgs_select_member on public.organizations for select
  using (id = (
    select organization_id from public.profiles
    where id = (select auth.uid())
  ));

-- ─────────────────────────────────────────────────────────────────────────────
-- user_configs
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists users_own_config on public.user_configs;

create policy users_own_config on public.user_configs for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
