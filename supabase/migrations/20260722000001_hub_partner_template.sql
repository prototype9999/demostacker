-- Partner co-marketing template — widen the hubs.template CHECK to accept 'partner'.
alter table public.hubs drop constraint if exists hubs_template_check;
alter table public.hubs add constraint hubs_template_check
  check (template in ('eval','event','exec','onboarding','qa','partner'));
