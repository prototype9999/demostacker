-- Onboarding RPCs are for signed-in users only (signup_email_status stays
-- callable by anon: the sign-up page needs it before an account exists).
revoke execute on function public.create_my_workspace(text) from public, anon;
revoke execute on function public.decide_join_request(uuid, boolean) from public, anon;
revoke execute on function public.list_join_requests() from public, anon;
revoke execute on function public.my_join_request() from public, anon;
grant execute on function public.create_my_workspace(text) to authenticated;
grant execute on function public.decide_join_request(uuid, boolean) to authenticated;
grant execute on function public.list_join_requests() to authenticated;
grant execute on function public.my_join_request() to authenticated;
