-- Sandbox Mode (beta): a third additive demo type.
--
--   'sandbox' — a live, interactive self-contained HTML clone of a captured page
--               (DOM serialised, scripts stripped, CSS/fonts/images inlined). The
--               app content is real editable HTML, so a sales engineer can
--               personalise text/numbers without engineering help.
--
-- This is purely additive: Standard, Video Mix and the existing 'replica' Clone
-- Mode are untouched. Storage tables (sandbox_screens / sandbox_linkmaps /
-- sandbox_events) and their RLS land in a follow-up migration once the capture +
-- editor + player surfaces are built; this migration only widens the type so a
-- demo can be tagged 'sandbox'.

alter table public.demos
  drop constraint if exists demos_demo_type_check;
alter table public.demos
  add constraint demos_demo_type_check
  check (demo_type in ('standard', 'video', 'replica', 'sandbox'));
