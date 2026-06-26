-- Demo type: distinguishes the three creation paths surfaced on the New Demo page.
--   'standard' — screen recording / screenshots → clickable step walkthrough (existing path)
--   'video'    — Video Mix: clips + still frames with timeline callouts
--   'replica'  — Replica Mode: self-contained HTML clones captured via the browser extension
-- Existing demos predate this column, so they default to 'standard'.

alter table public.demos
  add column if not exists demo_type text not null default 'standard';

alter table public.demos
  drop constraint if exists demos_demo_type_check;
alter table public.demos
  add constraint demos_demo_type_check
  check (demo_type in ('standard', 'video', 'replica'));
