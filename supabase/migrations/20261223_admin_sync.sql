-- Preserve legacy live_tests. The folder-based LMS uses its own tables.
begin;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (
 lower(coalesce(auth.jwt()->>'email',''))='tenalipost2027@gmail.com'
 or coalesce(auth.jwt()->'app_metadata'->>'role','')='admin'
 or exists(select 1 from public.admin_users where user_id=auth.uid())
 );
$$;
alter table public.profiles add column if not exists status text not null default 'active';
create or replace function public.account_active() returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and not exists(select 1 from profiles where id=auth.uid() and status='suspended');
$$;
create or replace function public.protect_profile_access() returns trigger language plpgsql set search_path=public as $$
begin
 if auth.uid() is not null and not public.is_admin() then
  if TG_OP='INSERT' and (new.role<>'student' or new.status<>'active') then raise exception 'Only administrators can change account access'; end if;
  if TG_OP='UPDATE' and (new.role is distinct from old.role or new.status is distinct from old.status) then raise exception 'Only administrators can change account access'; end if;
 end if;
 return new;
end $$;
drop trigger if exists protect_profile_access on public.profiles;
create trigger protect_profile_access before insert or update on public.profiles for each row execute function public.protect_profile_access();

alter table public.exams add column if not exists code text not null default '';
alter table public.exams add column if not exists subtitle text not null default '';
alter table public.exams add column if not exists icon_name text not null default 'school';
alter table public.mcq_topics add column if not exists icon text not null default 'book-open';
alter table public.mcq_topics add column if not exists is_active boolean not null default true;
insert into public.exams(id,title,code) values
 ('mts','MTS Examination','MTS'),('postman','Postman and Mail Guard','PMG'),
 ('pasa','Postal Assistant / Sorting Assistant','PA/SA'),('gds','GDS Examination','GDS'),
 ('general','General Preparation','GENERAL') on conflict(id) do nothing;

create table if not exists public.note_folders(
 id text primary key,name text not null check(length(trim(name))>0),parent_id text references public.note_folders(id) on delete cascade,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.pdf_materials(
 id text primary key,title text not null,description text not null default '',category_code text not null default 'NOTES',
 storage_path text not null default '',pdf_url text not null default '',file_size text not null default '0 KB',pages_count int not null default 1,
 is_free boolean not null default true,download_count int not null default 0,allow_download boolean not null default false,
 is_previewable boolean not null default true,folder_id text references public.note_folders(id) on delete set null,
 medium_code text not null default 'en',is_published boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.live_test_folders(
 id text primary key,name text not null,parent_id text references public.live_test_folders(id) on delete cascade,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.lms_live_tests(
 id text primary key,title text not null,description text not null default '',test_date timestamptz not null default now(),
 status text not null default 'draft' check(status in ('draft','published','closed')),
 answers_released boolean not null default false,folder_id text references public.live_test_folders(id) on delete set null,
 medium_code text not null default 'en',shuffle_questions boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.live_test_questions(
 id text primary key,test_id text not null references public.lms_live_tests(id) on delete cascade,
 question_key text not null default '',question_text text not null,option_a text not null,option_b text not null,
 option_c text not null default '',option_d text not null default '',correct_option text check(correct_option in ('A','B','C','D')),
 explanation text,display_order int not null default 1);
create table if not exists public.lms_live_test_submissions(
 id uuid primary key default gen_random_uuid(),test_id text not null references public.lms_live_tests(id) on delete cascade,
 user_id uuid not null references auth.users(id),student_name text not null default '',phone_number text not null default '',
 location text not null default '',email text not null default '',total_questions int not null,attempted_count int not null,
 correct_count int not null,wrong_count int not null,marks_obtained numeric not null,percentage numeric not null,
 answers jsonb not null default '{}',submitted_at timestamptz not null default now(),unique(test_id,user_id));
create index if not exists live_test_questions_test_idx on public.live_test_questions(test_id);
create index if not exists pdf_materials_folder_idx on public.pdf_materials(folder_id);

do $$
declare t text;
begin
 foreach t in array array['note_folders','pdf_materials','live_test_folders','lms_live_tests','live_test_questions','lms_live_test_submissions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  execute format('drop policy if exists admin_manage on public.%I',t);
  execute format('create policy admin_manage on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',t);
 end loop;
end $$;
drop policy if exists student_read on public.note_folders;
create policy student_read on public.note_folders for select to authenticated using(public.account_active());
drop policy if exists student_read on public.live_test_folders;
create policy student_read on public.live_test_folders for select to authenticated using(public.account_active());
drop policy if exists student_read on public.pdf_materials;
create policy student_read on public.pdf_materials for select to authenticated using(public.account_active() and is_published);
drop policy if exists student_read on public.lms_live_tests;
create policy student_read on public.lms_live_tests for select to authenticated using(public.account_active() and status in ('published','closed'));
drop policy if exists own_submission on public.lms_live_test_submissions;
create policy own_submission on public.lms_live_test_submissions for select to authenticated using(public.account_active() and user_id=auth.uid());
-- Students obtain questions through a function that withholds the answer key.
create or replace function public.read_test_questions(p_test_id text default null)
returns setof public.live_test_questions language sql stable security definer set search_path=public as $$
 select q.id,q.test_id,q.question_key,q.question_text,q.option_a,q.option_b,q.option_c,q.option_d,
 case when public.is_admin() or t.answers_released then q.correct_option else null end,
 case when public.is_admin() or t.answers_released then q.explanation else null end,q.display_order
 from live_test_questions q join lms_live_tests t on t.id=q.test_id
 where (p_test_id is null or q.test_id=p_test_id) and public.account_active()
 and (public.is_admin() or t.status in ('published','closed')) order by q.display_order;
$$;
create or replace function public.submit_lms_test(p_test_id text,p_answers jsonb)
returns setof public.lms_live_test_submissions language plpgsql security definer set search_path=public as $$
declare t public.lms_live_tests; p public.profiles; total int; attempted int; correct int;
begin
 if not public.account_active() then raise exception 'Sign in with an active account'; end if;
 select * into t from lms_live_tests where id=p_test_id for share;
 if t.id is null or t.status<>'published' or t.test_date>now() then raise exception 'This test is not accepting answers'; end if;
 if jsonb_typeof(p_answers)<>'object' then raise exception 'Invalid answers'; end if;
 if exists(select 1 from lms_live_test_submissions where test_id=p_test_id and user_id=auth.uid()) then
  return query select * from lms_live_test_submissions where test_id=p_test_id and user_id=auth.uid(); return;
 end if;
 select count(*),count(*) filter(where upper(p_answers->>id) in ('A','B','C','D')),
 count(*) filter(where upper(p_answers->>id)=correct_option) into total,attempted,correct
 from live_test_questions where test_id=p_test_id;
 if total=0 then raise exception 'This test has no questions'; end if;
 select * into p from profiles where id=auth.uid();
 return query insert into lms_live_test_submissions(test_id,user_id,student_name,phone_number,location,email,
 total_questions,attempted_count,correct_count,wrong_count,marks_obtained,percentage,answers)
 values(p_test_id,auth.uid(),coalesce(p.full_name,'Candidate'),coalesce(p.phone_number,''),coalesce(p.location,''),coalesce(p.email,''),
 total,attempted,correct,attempted-correct,correct,round(correct*100.0/total,2),p_answers)
 returning *;
end $$;
revoke all on function public.read_test_questions(text) from public,anon;
revoke all on function public.submit_lms_test(text,jsonb) from public,anon;
grant execute on function public.read_test_questions(text),public.submit_lms_test(text,jsonb) to authenticated;

-- Restrict suspended accounts without altering existing publication rules.
do $$
declare t text;
begin
 foreach t in array array['exams','mcq_topics','mcq_chapters','mcq_mediums','mcq_question_sets','mcq_questions','videos','video_folders','pdf_materials','lms_live_tests','live_test_questions'] loop
  execute format('drop policy if exists active_account_required on public.%I',t);
  execute format('create policy active_account_required on public.%I as restrictive for all to authenticated using (public.account_active()) with check (public.account_active())',t);
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('study-materials','study-materials',false,26214400,array['application/pdf']) on conflict(id) do nothing;
drop policy if exists study_material_admin on storage.objects;
create policy study_material_admin on storage.objects for all to authenticated using(bucket_id='study-materials' and public.is_admin()) with check(bucket_id='study-materials' and public.is_admin());
drop policy if exists study_material_read on storage.objects;
create policy study_material_read on storage.objects for select to authenticated using(bucket_id='study-materials' and public.account_active() and exists(select 1 from public.pdf_materials p where p.storage_path=name and p.is_published and p.is_previewable));
-- Cross-device updates. Polling in the app remains a fallback when realtime is unavailable.
do $$
declare t text;
begin
 foreach t in array array['settings','mcq_topics','mcq_chapters','mcq_questions','mcq_question_sets','videos','video_folders','home_banners','announcements','note_folders','pdf_materials','live_test_folders','lms_live_tests','live_test_questions'] loop
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end $$;

create or replace function public.log_content_change() returns trigger language plpgsql security definer set search_path=public as $$
declare row_data jsonb;
begin
 if not public.is_admin() then return coalesce(new,old); end if;
 row_data:=case when TG_OP='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 insert into admin_audit_logs(admin_email,action_type,target_entity,target_id,description)
 values(coalesce(auth.jwt()->>'email','administrator'),TG_OP,TG_TABLE_NAME,coalesce(row_data->>'id',row_data->>'key',''),
 TG_OP||' '||coalesce(row_data->>'title',row_data->>'name',row_data->>'key',row_data->>'id','item'));
 return coalesce(new,old);
end $$;
do $$
declare t text;
begin
 foreach t in array array['exams','settings','mcq_topics','mcq_chapters','mcq_questions','mcq_question_sets','videos','video_folders','home_banners','announcements','note_folders','pdf_materials','live_test_folders','lms_live_tests','live_test_questions'] loop
  execute format('drop trigger if exists log_content_change on public.%I',t);
  execute format('create trigger log_content_change after insert or update or delete on public.%I for each row execute function public.log_content_change()',t);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
