begin;
-- Ensure tokens belonging to an already deleted account cannot retain admin access.
create or replace function public.admin_identity_allowed() returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and exists(select 1 from auth.users where id=auth.uid()) and (
 lower(coalesce(auth.jwt()->>'email',''))='tenalipost2027@gmail.com'
 or coalesce(auth.jwt()->'app_metadata'->>'role','')='admin'
 or exists(select 1 from public.admin_users where user_id=auth.uid()));
$$;
create or replace function public.delete_own_account(p_confirmation text) returns void language plpgsql security definer set search_path=public as $$
declare actor uuid:=auth.uid(); actor_email text; r record;
begin
 if actor is null or p_confirmation is distinct from 'DELETE' then raise exception 'Signed-in account and explicit deletion confirmation required'; end if;
 select email into actor_email from auth.users where id=actor for update;
 if not found then raise exception 'Account not found'; end if;
 -- Remove the signed-in user's learning and notification records. Identifiers
 -- come from the schema, not client input. This function accepts no target ID.
 for r in select c.table_name,c.column_name from information_schema.columns c join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name where c.table_schema='public' and t.table_type='BASE TABLE' and c.column_name in ('user_id','student_id','profile_id') and c.data_type in ('uuid','text','character varying') order by case when c.table_name='admin_users' then 1 else 0 end loop
  execute format('delete from public.%I where %I::text=$1',r.table_name,r.column_name) using actor::text;
 end loop;
 -- Retain shared teaching content while removing its optional author link.
 for r in select table_name,column_name from information_schema.columns where table_schema='public' and column_name in ('created_by','uploaded_by') and is_nullable='YES' and data_type in ('uuid','text','character varying') loop
  execute format('update public.%I set %I=null where %I::text=$1',r.table_name,r.column_name,r.column_name) using actor::text;
 end loop;
 if to_regclass('public.suggestions') is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='suggestions' and column_name='email') then execute 'delete from public.suggestions where lower(email)=lower($1)' using actor_email; end if;
 if to_regclass('public.admin_audit_logs') is not null then update public.admin_audit_logs set admin_email='deleted-account' where lower(admin_email)=lower(actor_email); end if;
 if to_regclass('public.student_profiles') is not null then execute 'delete from public.student_profiles where id::text=$1' using actor::text; end if;
 delete from public.profiles where id=actor;
 for r in select column_name from information_schema.columns where table_schema='storage' and table_name='objects' and column_name in ('owner','owner_id') and is_nullable='YES' loop
  execute format('update storage.objects set %I=null where %I::text=$1',r.column_name,r.column_name) using actor::text;
 end loop;
 delete from auth.users where id=actor;
end $$;
revoke all on function public.delete_own_account(text) from public,anon;
grant execute on function public.delete_own_account(text) to authenticated;
notify pgrst,'reload schema';
commit;
