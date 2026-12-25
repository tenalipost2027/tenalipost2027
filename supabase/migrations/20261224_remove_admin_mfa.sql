-- Requested removal of the authenticator requirement. Preserve the same
-- server-controlled administrator allowlist and all existing RLS policies.
begin;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
 select public.admin_identity_allowed();
$$;
notify pgrst,'reload schema';
commit;
