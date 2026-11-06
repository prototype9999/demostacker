-- The original starter org was named for a single vendor. Rename it so the
-- product does not ship that name. The join code is left unchanged so signup
-- links that are already in use keep working.

update public.organizations
set name = 'Workspace'
where name = 'Strategy';
