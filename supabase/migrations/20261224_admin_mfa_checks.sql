-- Run only in SQL editor as the database owner. Claims below simulate verified
-- JWTs for policy tests; the application cannot issue or override these claims.
-- No test content is committed.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000123","role":"authenticated","email":"tenalipost2027@gmail.com","aal":"aal1"}',true);
do $$ begin
 if not public.admin_identity_allowed() then raise exception 'Admin must be able to reach MFA setup'; end if;
 if public.is_admin() then raise exception 'Password-only session obtained admin access'; end if;
 begin
  insert into public.note_folders(id,name) values ('mfa-smoke-test','MFA rollback fixture');
  raise exception 'Password-only session wrote a folder';
 exception when insufficient_privilege then null;
 end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000123","role":"authenticated","email":"student@example.invalid","aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$ begin
 if public.admin_identity_allowed() or public.is_admin() then raise exception 'Student MFA or editable metadata granted admin access'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000123","role":"authenticated","email":"tenalipost2027@gmail.com","aal":"aal2"}',true);
do $$ begin
 if not public.is_admin() then raise exception 'Verified admin was denied'; end if;
end $$;
insert into public.note_folders(id,name) values ('mfa-smoke-test','MFA rollback fixture');
select 'PASS: AAL1 blocked, AAL2 admin allowed, student MFA denied; fixture rolled back' as result;
rollback;
