-- Org Usage stats: one aggregate-only SECURITY DEFINER read powering the Org
-- Admin → Usage tab (Demos-delivered KPI + per-member table). A definer function
-- is required — share_events is owner-read (events_select_own), so org-wide
-- usage cannot be computed client-side. Only per-member aggregates leave this
-- function; individual viewer identities/emails never do.
--
-- Access: admins only. The gate lives in the `me` CTE — a non-admin caller (or
-- a superadmin with no organization) simply gets zero rows, which keeps the
-- function plain `language sql` like org_library_stats. The Org Admin page is
-- already UX-gated by canManageOrg; enforcement here is "empty result".
--
-- One "demo delivered" = one distinct (share_id, session_id) with at least one
-- event inside the window, on a share owned by a member of the caller's org
-- (shares.user_id → profiles.organization_id — shares carry no org column).
-- No 30-min visit splitting in v1 (same simplicity call as org_library_stats):
-- a viewer returning to the same share within the window counts once — unique
-- viewer sessions, a slight undercount vs the Analytics page's visit count.
--
-- Duration mirrors visitDurationMs() in analytics-service.ts: sum of heartbeat
-- duration_ms, falling back to the event span when no heartbeats landed.
-- Engagement mirrors org_library_stats: per-session best item_progress meta.pct
-- (anon-insertable, so parsed defensively; the least(...,100) clamp sits INSIDE
-- the case so an all-invalid session stays null, not 100), averaged over the
-- member's sessions that have any pct. Demo-type shares never emit
-- item_progress, so members with only demo shares return engagement_pct = null
-- (the UI shows "—" rather than an unfair 0).

create or replace function public.org_usage_stats(days_back integer default 30)
returns table (
  user_id           uuid,
  sessions          integer,
  total_duration_ms bigint,
  engagement_pct    numeric
)
language sql stable security definer set search_path = public as $$
  with me as (
    select organization_id as org
    from public.profiles
    where id = auth.uid()
      and (public.is_org_admin() or public.is_superadmin())
  ),
  member_shares as (
    select s.id as share_id, s.user_id
    from me
    join public.profiles p on p.organization_id = me.org
    join public.shares s on s.user_id = p.id
  ),
  sess as (
    select ms.user_id, e.share_id, e.session_id,
           coalesce(
             nullif(sum(coalesce(e.duration_ms, 0)), 0),
             (extract(epoch from (max(e.created_at) - min(e.created_at))) * 1000)::bigint
           ) as duration_ms,
           max(case
             when e.event_type = 'item_progress'
              and e.meta->>'pct' ~ '^[0-9]+(\.[0-9]+)?$'
             then least((e.meta->>'pct')::numeric, 100)
           end) as pct
    from member_shares ms
    join public.share_events e on e.share_id = ms.share_id
    where e.created_at >= now()
      - make_interval(days => least(greatest(coalesce(days_back, 30), 1), 365))
    group by ms.user_id, e.share_id, e.session_id
  )
  select
    s.user_id,
    count(*)::int,
    sum(s.duration_ms)::bigint,
    round(avg(s.pct)::numeric, 0)   -- avg ignores null-pct sessions; null when none
  from sess s
  group by s.user_id;
$$;

revoke execute on function public.org_usage_stats(integer) from public, anon;
grant  execute on function public.org_usage_stats(integer) to authenticated;
