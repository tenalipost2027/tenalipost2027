begin;
create or replace function public.account_active() returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (public.is_admin() or exists(select 1 from profiles where id=auth.uid() and status='active'));
$$;
drop policy if exists prevent_self_delete on public.profiles;
create policy prevent_self_delete on public.profiles as restrictive for delete to authenticated using(public.is_admin());
drop policy if exists study_material_read on storage.objects;
create policy study_material_read on storage.objects for select to authenticated using(bucket_id='study-materials' and public.account_active() and exists(select 1 from public.pdf_materials p where p.storage_path=name and p.is_published and (p.is_previewable or p.allow_download)));

create or replace function public.admin_import_mcqs(p_set_id text,p_rows jsonb,p_replace boolean,p_publish boolean)
returns void language plpgsql security definer set search_path=public as $$
declare c text;
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 then raise exception 'No valid questions to import'; end if;
 select chapter_id into c from mcq_question_sets where id=p_set_id for update;
 if c is null then raise exception 'Select a chapter and language first'; end if;
 if p_replace then delete from mcq_questions where question_set_id=p_set_id; end if;
 insert into mcq_questions(id,question_set_id,chapter_id,question_key,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,language,difficulty,display_order,status)
 select x.id,p_set_id,c,coalesce(x.question_key,''),x.question_text,x.option_a,x.option_b,coalesce(x.option_c,''),coalesce(x.option_d,''),upper(x.correct_option),coalesce(x.explanation,''),coalesce(x.language,'en'),coalesce(x.difficulty,'Medium'),coalesce(x.display_order,1),case when p_publish then 'published' else 'draft' end
 from jsonb_to_recordset(p_rows) as x(id text,question_key text,question_text text,option_a text,option_b text,option_c text,option_d text,correct_option text,explanation text,language text,difficulty text,display_order int);
 if p_publish then
  update mcq_question_sets set status='published',published_at=now() where id=p_set_id;
  update mcq_chapters set is_published=true where id=c;
 end if;
end $$;

create or replace function public.admin_delete_mcq_folder(p_id text) returns void language plpgsql security definer set search_path=public as $$
declare ids text[]; chapters text[];
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 with recursive tree as(select id from mcq_topics where id=p_id union select t.id from mcq_topics t join tree on t.parent_id=tree.id) select array_agg(id) into ids from tree;
 select array_agg(id) into chapters from mcq_chapters where topic_id=any(ids);
 delete from mcq_questions where chapter_id=any(chapters);
 delete from mcq_question_sets where chapter_id=any(chapters);
 delete from mcq_chapters where id=any(chapters);
 delete from mcq_topics where id=any(ids);
end $$;

create or replace function public.admin_import_test_questions(p_test_id text,p_rows jsonb,p_replace boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 perform 1 from lms_live_tests where id=p_test_id for update;
 if not found then raise exception 'Test not found'; end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 then raise exception 'No valid questions'; end if;
 if p_replace then delete from live_test_questions where test_id=p_test_id; end if;
 insert into live_test_questions(id,test_id,question_key,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,display_order)
 select x.id,p_test_id,coalesce(x.question_key,''),x.question_text,x.option_a,x.option_b,coalesce(x.option_c,''),coalesce(x.option_d,''),upper(x.correct_option),x.explanation,coalesce(x.display_order,1)
 from jsonb_to_recordset(p_rows) as x(id text,question_key text,question_text text,option_a text,option_b text,option_c text,option_d text,correct_option text,explanation text,display_order int);
end $$;
create or replace function public.admin_duplicate_test(p_id text)
returns text language plpgsql security definer set search_path=public as $$
declare new_id text:=gen_random_uuid()::text;
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 insert into lms_live_tests(id,title,description,test_date,status,folder_id,medium_code,shuffle_questions)
 select new_id,title||' (Copy)',description,now(),'draft',folder_id,medium_code,true from lms_live_tests where id=p_id;
 if not found then raise exception 'Test not found'; end if;
 insert into live_test_questions(id,test_id,question_key,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,display_order)
 select gen_random_uuid()::text,new_id,question_key,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,row_number() over(order by random())::int
 from live_test_questions where test_id=p_id;
 return new_id;
end $$;
create or replace function public.admin_publish_chapter(p_id text,p_published boolean) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 update mcq_chapters set is_published=p_published where id=p_id;
 update mcq_question_sets set status=case when p_published then 'published' else 'draft' end,published_at=case when p_published then now() else null end where chapter_id=p_id;
 update mcq_questions set status=case when p_published then 'published' else 'draft' end where chapter_id=p_id;
end $$;
revoke all on function public.admin_import_mcqs(text,jsonb,boolean,boolean),public.admin_delete_mcq_folder(text),public.admin_import_test_questions(text,jsonb,boolean),public.admin_duplicate_test(text),public.admin_publish_chapter(text,boolean) from public,anon;
grant execute on function public.admin_import_mcqs(text,jsonb,boolean,boolean),public.admin_delete_mcq_folder(text),public.admin_import_test_questions(text,jsonb,boolean),public.admin_duplicate_test(text),public.admin_publish_chapter(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;

