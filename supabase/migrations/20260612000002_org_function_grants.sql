-- Harden function privileges. Supabase's default privileges grant EXECUTE to
-- anon + authenticated on every function created in `public`, which exposes them as
-- REST RPCs. Lock them down to exactly who needs them:
--   handle_new_user — trigger only (runs regardless of EXECUTE grant); never callable.
--   is_superadmin   — needed by `authenticated` for RLS policy evaluation; not by anon.
--   check_company_code — intentionally callable by the (pre-auth) signup form: anon + authenticated.

revoke execute on function public.handle_new_user()        from public, anon, authenticated;
revoke execute on function public.is_superadmin()          from public, anon;

grant  execute on function public.is_superadmin()          to authenticated;
grant  execute on function public.check_company_code(text) to anon, authenticated;
