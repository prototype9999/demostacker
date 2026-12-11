-- enforce_shared_hub_limit() is a trigger function; it is never meant to be
-- called through the API. Drop the default PUBLIC execute grant (the advisor
-- flags it as an exposed SECURITY DEFINER RPC). The trigger keeps working.
revoke execute on function public.enforce_shared_hub_limit() from public, anon, authenticated;
