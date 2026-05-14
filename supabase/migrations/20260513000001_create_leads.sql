create table if not exists public.leads (
  id                bigint generated always as identity primary key,
  user_id           uuid references auth.users(id) on delete set null,
  name              text not null,
  email             text not null,
  company           text not null,
  size              text not null,
  size_label        text not null,
  platforms         text[] not null,
  platform_label    text not null,
  savings           numeric not null,
  spend             numeric not null,
  pct_bill          numeric not null,
  consumption_pct   numeric not null,
  deflection_pct    numeric not null,
  ai_pct            numeric not null,
  bi_pct            numeric not null,
  sensitivity_mode  text not null,
  growth_rate       numeric not null,
  yr1               numeric not null,
  yr2               numeric not null,
  yr3               numeric not null,
  total3yr          numeric not null,
  email_sent        boolean not null default false,
  saved_at          timestamptz not null default now()
);

alter table public.leads enable row level security;

create policy "insert_lead"
  on public.leads for insert
  with check (true);

create policy "select_own_leads"
  on public.leads for select
  using (auth.uid() = user_id or user_id is null);

create policy "delete_own_leads"
  on public.leads for delete
  using (auth.uid() = user_id);
