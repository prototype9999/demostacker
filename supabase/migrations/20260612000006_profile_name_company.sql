-- Add company_name to profiles; expose it to the save-profile flow;
-- update the new-user trigger to capture it from signup metadata.

alter table public.profiles
  add column if not exists company_name text;

-- Allow authenticated users to edit their own company_name (the existing
-- column-level grant for full_name was set in 20260612000003; extend it).
grant update (company_name) on public.profiles to authenticated;

-- Update trigger so new signups get company_name stored immediately.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  org  public.organizations%rowtype;
  used integer;
begin
  select * into org from public.organizations
    where join_code = nullif(new.raw_user_meta_data->>'company_code', '');

  if org.id is null then
    raise exception 'INVALID_COMPANY_CODE';
  end if;

  if org.seat_limit > 0 then
    select count(*) into used from public.profiles where organization_id = org.id;
    if used >= org.seat_limit then
      raise exception 'ORG_SEATS_FULL';
    end if;
  end if;

  insert into public.profiles (id, organization_id, email, full_name, company_name)
  values (
    new.id,
    org.id,
    new.email,
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'company_name', '')
  );
  return new;
end; $$;
