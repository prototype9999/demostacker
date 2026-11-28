-- Cloud billing columns + document aiAssist feature flag (jsonb features).
-- Seat enforcement continues to use organizations.seat_limit.

alter table public.organizations
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text,
  add column if not exists subscription_status text default 'none';

comment on column public.organizations.stripe_customer_id is 'Stripe Customer id for DemoStacker Cloud billing';
comment on column public.organizations.stripe_subscription_id is 'Stripe Subscription id for seat billing';
comment on column public.organizations.subscription_status is 'none|trialing|active|past_due|canceled';

create index if not exists organizations_stripe_customer_id_idx
  on public.organizations (stripe_customer_id)
  where stripe_customer_id is not null;
