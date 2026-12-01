-- Store whether the org's Cloud subscription is billed monthly or yearly.

alter table public.organizations
  add column if not exists billing_interval text;

comment on column public.organizations.billing_interval is
  'Stripe seat subscription interval: month | year (null when never subscribed)';
