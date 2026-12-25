-- Keep the existing server-controlled administrator allowlist, and require
-- Supabase-verified MFA for all existing policies/RPCs that call is_admin().
begin;
create or replace function public.admin_identity_allowed()
returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (
 lower(coalesce(auth.jwt()->>'email',''))='tenalipost2027@gmail.com'
 or coalesce(auth.jwt()->'app_metadata'->>'role','')='admin'
 or exists(select 1 from public.admin_users where user_id=auth.uid())
 );
$$;
revoke all on function public.admin_identity_allowed() from public, anon;
grant execute on function public.admin_identity_allowed() to authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
 select public.admin_identity_allowed()
 and coalesce(auth.jwt()->>'aal','')='aal2';
$$;
notify pgrst,'reload schema';
commit;
