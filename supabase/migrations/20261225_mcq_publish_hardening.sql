begin;
create or replace function public.validate_mcq_publication() returns trigger language plpgsql set search_path=public as $$
begin
 if TG_TABLE_NAME='mcq_chapters' then
  if new.is_published then
   if not exists(select 1 from mcq_questions q join mcq_question_sets s on s.id=q.question_set_id join mcq_mediums m on m.id=s.medium_id where q.chapter_id=new.id and q.status='published' and s.status='published' and m.is_active) then raise exception 'Choose a medium, add questions, then publish the chapter'; end if;
   if exists(select 1 from mcq_questions q join mcq_question_sets s on s.id=q.question_set_id join mcq_mediums m on m.id=s.medium_id where q.chapter_id=new.id and (length(trim(q.question_text))=0 or length(trim(q.option_a))=0 or length(trim(q.option_b))=0 or length(trim(q.option_c))=0 or length(trim(q.option_d))=0 or upper(q.correct_option) not in ('A','B','C','D') or q.language<>m.code or not m.is_active)) then raise exception 'Review incomplete questions and medium before publishing'; end if;
  end if;
 elsif TG_TABLE_NAME='mcq_question_sets' then
  if new.status='published' and not exists(select 1 from mcq_questions q where q.question_set_id=new.id) then raise exception 'An empty medium cannot be published'; end if;
 end if;
 return new;
end $$;
create or replace function public.unpublish_empty_mcq_content() returns trigger language plpgsql security definer set search_path=public as $$
begin
 update mcq_question_sets s set status='draft',published_at=null where s.id=old.question_set_id and not exists(select 1 from mcq_questions q where q.question_set_id=s.id and q.status='published');
 update mcq_chapters c set is_published=false where c.id=old.chapter_id and not exists(select 1 from mcq_questions q where q.chapter_id=c.id and q.status='published');
 return null;
end $$;
drop trigger if exists unpublish_empty_mcq_content on public.mcq_questions;
create trigger unpublish_empty_mcq_content after delete or update of status,chapter_id,question_set_id on public.mcq_questions for each row execute function public.unpublish_empty_mcq_content();
create or replace function public.validate_published_mcq_question() returns trigger language plpgsql set search_path=public as $$
begin
 if new.status='published' then
  if length(trim(new.question_text))=0 or length(trim(new.option_a))=0 or length(trim(new.option_b))=0 or length(trim(new.option_c))=0 or length(trim(new.option_d))=0 or upper(new.correct_option) not in ('A','B','C','D') then raise exception 'A published question needs four options and a valid answer'; end if;
  if not exists(select 1 from mcq_question_sets s join mcq_mediums m on m.id=s.medium_id where s.id=new.question_set_id and s.chapter_id=new.chapter_id and m.code=new.language and m.is_active) then raise exception 'Select a matching chapter and medium before publishing questions'; end if;
 end if;
 return new;
end $$;
drop trigger if exists validate_published_mcq_question on public.mcq_questions;
create trigger validate_published_mcq_question before insert or update on public.mcq_questions for each row execute function public.validate_published_mcq_question();
notify pgrst,'reload schema';
commit;
