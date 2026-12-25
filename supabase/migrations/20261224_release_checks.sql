-- Functional checks with transaction-only test users/content. Never commit.
begin;
select set_config('qa.admin_claims',(select jsonb_build_object('sub',id,'email',email,'role','authenticated','aal','aal1')::text from auth.users where lower(email)='tenalipost2027@gmail.com' limit 1),true);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,role,aud) values
 ('00000000-0000-4000-8000-000000000101','qa-release-one@example.invalid',now(),'{"full_name":"QA rollback one"}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000000102','qa-release-two@example.invalid',now(),'{"full_name":"QA rollback two"}','authenticated','authenticated');
insert into public.profiles(id,email,full_name,role,status) values
 ('00000000-0000-4000-8000-000000000101','qa-release-one@example.invalid','QA rollback one','student','active'),
 ('00000000-0000-4000-8000-000000000102','qa-release-two@example.invalid','QA rollback two','student','active')
 on conflict(id) do update set status='active',role='student';
select set_config('request.jwt.claims',current_setting('qa.admin_claims'),true);
set local role authenticated;
insert into public.mcq_topics(id,name,is_published) values('qa-release-topic','QA rollback subject',true);
insert into public.mcq_chapters(id,topic_id,title) values('qa-release-chapter','qa-release-topic','QA rollback chapter');
insert into public.mcq_question_sets(id,chapter_id,medium_id) values('qa-release-set','qa-release-chapter','med-en');
do $$ declare blocked boolean:=false; begin
 if (select is_published from mcq_chapters where id='qa-release-chapter') then raise exception 'New chapter auto-published'; end if;
 if (select status from mcq_question_sets where id='qa-release-set')<>'draft' then raise exception 'New medium auto-published'; end if;
 begin perform admin_publish_chapter('qa-release-chapter',true); exception when others then blocked:=true; end;
 if not blocked then raise exception 'Empty chapter publishing allowed'; end if;
end $$;
insert into public.mcq_questions(id,chapter_id,question_set_id,question_text,option_a,option_b,option_c,option_d,correct_option,language,status)
 values('qa-release-question','qa-release-chapter','qa-release-set','2 + 2?','4','3','2','1','A','en','draft');
select public.admin_publish_chapter('qa-release-chapter',true);
do $$ begin
 if not (select is_published from mcq_chapters where id='qa-release-chapter') then raise exception 'Valid chapter did not publish'; end if;
 if (select status from mcq_questions where id='qa-release-question')<>'published' then raise exception 'Question not published'; end if;
end $$;
insert into public.announcements(id,title,message,is_published) values('00000000-0000-4000-8000-000000000201','QA rollback notice','QA rollback message',false);
update public.announcements set is_published=true where id='00000000-0000-4000-8000-000000000201';
update public.announcements set is_published=false where id='00000000-0000-4000-8000-000000000201';
update public.announcements set is_published=true where id='00000000-0000-4000-8000-000000000201';
do $$ begin
 if (select count(*) from announcement_push_jobs where announcement_id='00000000-0000-4000-8000-000000000201')<>1 then raise exception 'Duplicate push job or missing queue'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","email":"qa-release-one@example.invalid","role":"authenticated","aal":"aal1","user_metadata":{"role":"admin"}}',true);
do $$ declare blocked boolean:=false; begin
 if public.is_admin() then raise exception 'Editable role granted admin'; end if;
 if not exists(select 1 from mcq_topics where id='qa-release-topic') or not exists(select 1 from mcq_questions where id='qa-release-question') then raise exception 'Published subject/questions hidden from student'; end if;
 begin perform admin_publish_chapter('qa-release-chapter',false); exception when others then blocked:=true; end;
 if not blocked then raise exception 'Student published content'; end if;
end $$;
insert into public.announcement_dismissals(user_id,announcement_id) values('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000201');
select public.register_device_push_token('ExpoPushToken[qa-release-rollback]');
do $$ declare blocked boolean:=false; begin
 begin insert into announcement_dismissals(user_id,announcement_id) values('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000201'); exception when insufficient_privilege then blocked:=true; end;
 if not blocked then raise exception 'User dismissed another user notice'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","email":"qa-release-two@example.invalid","role":"authenticated","aal":"aal1"}',true);
do $$ begin
 if exists(select 1 from announcement_dismissals) then raise exception 'Dismissal leaked across users'; end if;
 if exists(select 1 from device_push_tokens) then raise exception 'Device tokens leaked across users'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","email":"qa-release-one@example.invalid","role":"authenticated","aal":"aal1"}',true);
do $$ declare blocked boolean:=false; begin
 begin perform delete_own_account('NO'); exception when others then blocked:=true; end;
 if not blocked then raise exception 'Deletion without confirmation allowed'; end if;
end $$;
select public.delete_own_account('DELETE');
reset role;
do $$ begin
 if exists(select 1 from auth.users where id='00000000-0000-4000-8000-000000000101') then raise exception 'Authentication account not deleted'; end if;
 if exists(select 1 from profiles where id='00000000-0000-4000-8000-000000000101') then raise exception 'Profile not deleted'; end if;
 if exists(select 1 from device_push_tokens where user_id='00000000-0000-4000-8000-000000000101') or exists(select 1 from announcement_dismissals where user_id='00000000-0000-4000-8000-000000000101') then raise exception 'Account data not deleted'; end if;
 if not exists(select 1 from auth.users where id='00000000-0000-4000-8000-000000000102') then raise exception 'Another account affected'; end if;
 if not exists(select 1 from mcq_questions where id='qa-release-question') then raise exception 'Shared teaching content deleted'; end if;
end $$;
select 'PASS: draft defaults, empty publish blocked, medium/questions publish, student reads, admin isolation, push deduplication, per-user dismissals, token isolation, confirmed self-deletion and preservation of other accounts/content' as result;
rollback;
