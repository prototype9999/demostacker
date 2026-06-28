-- Remove the Live Capture feature.
--
-- Live (network record/replay) couldn't reproduce canvas/auth SPAs (e.g. MicroStrategy)
-- and is retired. Drop its table, re-point any test demos off the 'live' type, and
-- revert the demo_type check to the three supported paths (standard/video/replica).
-- ('replica' is now Clone Mode: screenshots connected by clickable hotspots.)

drop table if exists public.live_captures;

update public.demos set demo_type = 'standard' where demo_type = 'live';

alter table public.demos drop constraint if exists demos_demo_type_check;
alter table public.demos
  add constraint demos_demo_type_check
  check (demo_type in ('standard', 'video', 'replica'));
