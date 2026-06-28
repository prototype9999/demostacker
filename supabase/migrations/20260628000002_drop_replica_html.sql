-- Retire the old HTML-clone Replica machinery.
--
-- Clone Mode now runs on `demo_steps` (screenshots + clickable hotspot overlays),
-- the same model as Standard/Video demos, so the standalone HTML-clone storage is
-- no longer used. The `demos.demo_type = 'replica'` value stays (it means Clone
-- Mode); only the old per-screen HTML tables are removed.
--
-- These tables held captured HTML pages and their click→screen link maps for the
-- retired DOM-clone path. Dropping them also removes their RLS policies, indexes
-- and foreign keys.

drop table if exists public.replica_linkmaps cascade;
drop table if exists public.replica_screens cascade;
