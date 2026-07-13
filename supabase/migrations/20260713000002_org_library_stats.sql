-- Org Library stats: one aggregate-only SECURITY DEFINER read powering the
-- Certified score (peer ratings + reuse + viewer engagement) on the Shared
-- assets tab. A definer function is required here — share_events is owner-read
-- (events_select_own), so org-wide engagement cannot be computed client-side,
-- and counting "in N hubs" client-side would mean downloading every org hub's
-- full content JSONB. Only aggregates leave this function: per-item averages,
-- counts, and the caller's own rating. Who-rated-what never leaks.
--
-- Reuse matching: hub items stamp `library_asset_id` going forward (see
-- AddContentPicker); legacy hub items are matched by the asset's public media
-- URL, which is how assets were added to hubs before the stamp existed. Demos
-- already carry `demo_id` on hub items.
--
-- Engagement: average over viewer sessions of each session's best
-- item_progress pct (`meta.pct`, the same signal analytics-service reads).
-- Sessions that only opened an item are excluded — item_progress only fires
-- for media that reports progress, so counting opens as 0% would unfairly tank
-- non-video content. No rollup table in v1: org-scale data (dozens of hubs)
-- is fine to aggregate on demand; a nightly rollup is the future optimization
-- if this ever gets slow.
--
-- Quarter columns (_q) power "Top certified this quarter"; the client falls
-- back to all-time when the quarter is sparse. Composite score weighting lives
-- client-side in lib/studio/org-library-score.ts (scoreVisit() precedent).

create or replace function public.org_library_stats()
returns table (
  item_id          uuid,
  rating_avg       numeric,
  rating_count     integer,
  rating_avg_q     numeric,
  rating_count_q   integer,
  my_rating        smallint,
  hub_count        integer,
  completion_pct   numeric,
  completion_pct_q numeric
)
language sql stable security definer set search_path = public as $$
  with me as (
    select organization_id as org from public.profiles where id = auth.uid()
  ),
  items as (
    select i.id, i.organization_id, i.asset_id, i.demo_id, i.snapshot->>'url' as url
    from public.org_library_items i, me
    where i.organization_id = me.org and i.status in ('listed','certified')
  ),
  -- Every org hub's content JSONB, flattened to one row per hub item.
  hub_items as (
    select h.id as hub_id,
           hi.item->>'id'               as hub_item_id,
           hi.item->>'library_asset_id' as asset_ref,
           hi.item->>'demo_id'          as demo_ref,
           hi.item->>'url'              as url
    from public.hubs h, me
    cross join lateral jsonb_array_elements(coalesce(h.content->'topics', '[]'::jsonb)) tp(topic)
    cross join lateral jsonb_array_elements(coalesce(tp.topic->'videos', '[]'::jsonb)) hi(item)
    where h.organization_id = me.org and h.archived_at is null
  ),
  matched as (
    select i.id as item_id, hi.hub_id, hi.hub_item_id
    from items i
    join hub_items hi on
         (i.asset_id is not null
          and (hi.asset_ref = i.asset_id::text
               or (hi.url is not null and hi.url = i.url)))
      or (i.demo_id is not null and hi.demo_ref = i.demo_id::text)
  ),
  -- Best progress per (item, viewer session) across shares of the matched hubs.
  -- meta.pct is anon-insertable, so parse defensively and clamp to 0..100.
  -- The clamp sits INSIDE the case: least(100, max(...)) would turn an
  -- all-invalid session into 100, because LEAST ignores null arguments.
  progress as (
    select m.item_id, e.session_id,
           max(case
             when e.meta->>'pct' ~ '^[0-9]+(\.[0-9]+)?$'
             then least((e.meta->>'pct')::numeric, 100)
           end) as pct,
           max(e.created_at) as at
    from (select distinct item_id, hub_id, hub_item_id from matched) m
    join public.shares s on s.hub_id = m.hub_id
    join public.share_events e on e.share_id = s.id
                              and e.item_id = m.hub_item_id
                              and e.event_type = 'item_progress'
    group by m.item_id, e.session_id
  ),
  q as (select date_trunc('quarter', now()) as start)
  select
    i.id,
    round(avg(r.stars)::numeric, 1),
    count(r.stars)::int,
    round((avg(r.stars) filter (
      where coalesce(r.updated_at, r.created_at) >= (select start from q)))::numeric, 1),
    (count(r.stars) filter (
      where coalesce(r.updated_at, r.created_at) >= (select start from q)))::int,
    (select mr.stars from public.org_item_ratings mr
      where mr.item_id = i.id and mr.user_id = auth.uid()),
    (select count(distinct m.hub_id)::int from matched m where m.item_id = i.id),
    (select round(avg(p.pct)::numeric, 0) from progress p
      where p.item_id = i.id and p.pct is not null),
    (select round(avg(p.pct)::numeric, 0) from progress p
      where p.item_id = i.id and p.pct is not null and p.at >= (select start from q))
  from items i
  left join public.org_item_ratings r on r.item_id = i.id
  group by i.id;
$$;

revoke execute on function public.org_library_stats() from public, anon;
grant  execute on function public.org_library_stats() to authenticated;
