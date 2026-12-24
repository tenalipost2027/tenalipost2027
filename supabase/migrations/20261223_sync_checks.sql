-- All records and identities in this functional check are rolled back.
begin;
select set_config('request.jwt.claims',(select jsonb_build_object('sub',id,'email',email,'role','authenticated')::text from auth.users where lower(email)='tenalipost2027@gmail.com' limit 1),true);
set local role authenticated;
do $$ begin if not public.is_admin() then raise exception 'Admin verification failed'; end if; end $$;
insert into public.mcq_topics(id,name,is_published) values('qa-sync-topic','QA subject',true);
insert into public.mcq_chapters(id,topic_id,title,is_published) values('qa-sync-chapter','qa-sync-topic','QA chapter',true);
insert into public.mcq_question_sets(id,chapter_id,medium_id,status) values('qa-sync-set','qa-sync-chapter','med-en','published');
insert into public.mcq_questions(id,question_set_id,chapter_id,question_text,option_a,option_b,correct_option,status) values('qa-sync-mcq','qa-sync-set','qa-sync-chapter','2 + 2?','4','3','A','published');
insert into public.note_folders(id,name) values('qa-sync-notes','QA PDFs');
insert into public.pdf_materials(id,title,folder_id,is_published,pdf_url) values('qa-sync-pdf','QA published PDF','qa-sync-notes',true,'https://example.invalid/test.pdf'),('qa-sync-draft-pdf','QA draft PDF','qa-sync-notes',false,'https://example.invalid/draft.pdf');
insert into public.video_folders(id,exam_id,name) values('qa-sync-videos','mts','QA videos');
insert into public.videos(id,title,youtube_url,exam_id,folder_id,is_published) values('qa-sync-video','QA video','https://www.youtube.com/watch?v=qa_test_only','mts','qa-sync-videos',true);
insert into public.live_test_folders(id,name) values('qa-sync-tests','QA tests');
insert into public.lms_live_tests(id,title,test_date,status,folder_id) values('qa-sync-test','QA test','2020-01-01','published','qa-sync-tests'),('qa-sync-draft-test','QA draft test','2020-01-01','draft','qa-sync-tests');
insert into public.live_test_questions(id,test_id,question_text,option_a,option_b,correct_option) values('qa-sync-question','qa-sync-test','2 + 2?','4','3','A');
insert into public.settings(key,value) values('qa_sync_check','ok') on conflict(key) do update set value='ok';

do $$
declare copy_id text; blocked boolean:=false;
begin
 perform admin_import_mcqs('qa-sync-set','[{"id":"qa-sync-imported","question_text":"3 + 3?","option_a":"6","option_b":"7","correct_option":"A"}]',true,true);
 if (select count(*) from mcq_questions where question_set_id='qa-sync-set')<>1 then raise exception 'Import did not replace the set'; end if;
 begin
  perform admin_import_mcqs('qa-sync-set','[{"id":"qa-sync-invalid","option_a":"6","option_b":"7"}]',true,true);
 exception when others then blocked:=true; end;
 if not blocked or not exists(select 1 from mcq_questions where id='qa-sync-imported') then raise exception 'Failed import lost existing questions'; end if;
 perform admin_publish_chapter('qa-sync-chapter',false);
 if exists(select 1 from mcq_questions where chapter_id='qa-sync-chapter' and status='published') then raise exception 'Unpublish did not propagate'; end if;
 perform admin_publish_chapter('qa-sync-chapter',true);
 perform admin_import_test_questions('qa-sync-test','[{"id":"qa-sync-question","question_text":"2 + 2?","option_a":"4","option_b":"3","correct_option":"A"}]',true);
 copy_id:=admin_duplicate_test('qa-sync-test');
 if not exists(select 1 from lms_live_tests where id=copy_id and status='draft') or (select count(*) from live_test_questions where test_id=copy_id)<>1 then raise exception 'Test copy missing questions'; end if;
 insert into mcq_topics(id,name,parent_id) values('qa-nested','Nested','qa-sync-topic');
 perform admin_delete_mcq_folder('qa-nested');
 if exists(select 1 from mcq_topics where id='qa-nested') then raise exception 'Folder delete failed'; end if;
end $$;
reset role;
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values('ffffffff-ffff-4fff-afff-ffffffffffe1','qa-sync@example.invalid','{"provider":"email","providers":["email"]}','{"full_name":"QA Student","role":"admin"}');
select set_config('request.jwt.claims','{"sub":"ffffffff-ffff-4fff-afff-ffffffffffe1","email":"qa-sync@example.invalid","role":"authenticated","user_metadata":{"role":"admin"}}',true);
set local role authenticated;
do $$
declare r public.lms_live_test_submissions; blocked boolean:=false;
begin
 if public.is_admin() then raise exception 'A user-editable role granted administrator access'; end if;
 if (select count(*) from pdf_materials where id='qa-sync-pdf')<>1 then raise exception 'Published PDF not visible'; end if;
 if exists(select 1 from pdf_materials where id='qa-sync-draft-pdf') then raise exception 'Draft PDF leaked'; end if;
 if exists(select 1 from lms_live_tests where id='qa-sync-draft-test') then raise exception 'Draft test leaked'; end if;
 if not exists(select 1 from videos where id='qa-sync-video') then raise exception 'Published video not visible'; end if;
 if not exists(select 1 from mcq_questions where id='qa-sync-imported') then raise exception 'Published MCQ not visible'; end if;
 if exists(select 1 from live_test_questions where id='qa-sync-question') then raise exception 'Answer table exposed'; end if;
 if (select correct_option from read_test_questions('qa-sync-test') limit 1) is not null then raise exception 'Answer key exposed'; end if;
 select * into r from submit_lms_test('qa-sync-test','{"qa-sync-question":"A"}');
 if r.correct_count<>1 or r.percentage<>100 then raise exception 'Server scoring incorrect'; end if;
 perform submit_lms_test('qa-sync-test','{"qa-sync-question":"B"}');
 if (select count(*) from lms_live_test_submissions where test_id='qa-sync-test')<>1 then raise exception 'Duplicate submission'; end if;
 begin update profiles set role='admin' where id=auth.uid(); exception when others then blocked:=true; end;
 if not blocked then raise exception 'Student can change own administrator role'; end if;
end $$;

reset role;
select set_config('request.jwt.claims',(select jsonb_build_object('sub',id,'email',email,'role','authenticated')::text from auth.users where lower(email)='tenalipost2027@gmail.com' limit 1),true);
set local role authenticated;
update profiles set status='suspended' where id='ffffffff-ffff-4fff-afff-ffffffffffe1';
select set_config('request.jwt.claims','{"sub":"ffffffff-ffff-4fff-afff-ffffffffffe1","email":"qa-sync@example.invalid","role":"authenticated"}',true);
do $$
begin
 if public.account_active() then raise exception 'Suspended account is active'; end if;
 if exists(select 1 from pdf_materials where id='qa-sync-pdf') then raise exception 'Suspended account can read PDFs'; end if;
 if exists(select 1 from read_test_questions('qa-sync-test')) then raise exception 'Suspended account can read test'; end if;
 delete from profiles where id=auth.uid();
 if not exists(select 1 from profiles where id=auth.uid()) then raise exception 'Student can erase their suspension'; end if;
end $$;
reset role;
rollback;
select 'PASS: admin writes, student reads, draft isolation, answer protection, scoring, duplicate protection, role protection, atomic imports, test copies, chapter publishing, suspended accounts. Test changes rolled back.' as result;

