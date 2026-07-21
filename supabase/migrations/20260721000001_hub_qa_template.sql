-- Q&A collection template — widen the hubs.template CHECK to accept 'qa'.
alter table public.hubs drop constraint if exists hubs_template_check;
alter table public.hubs add constraint hubs_template_check
  check (template in ('eval','event','exec','onboarding','qa'));
