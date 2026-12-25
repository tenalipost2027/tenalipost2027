begin;
alter table public.mcq_chapters alter column is_published set default false;
alter table public.mcq_question_sets alter column status set default 'draft';
update public.mcq_question_sets s set status='draft',published_at=null where not exists(select 1 from public.mcq_questions q where q.question_set_id=s.id);
update public.mcq_chapters c set is_published=false where not exists(select 1 from public.mcq_questions q where q.chapter_id=c.id);

create or replace function public.validate_mcq_publication() returns trigger language plpgsql set search_path=public as $$
begin
 if TG_TABLE_NAME='mcq_chapters' then
 if new.is_published then
  if not exists(select 1 from mcq_questions q join mcq_question_sets s on s.id=q.question_set_id join mcq_mediums m on m.id=s.medium_id where q.chapter_id=new.id and q.status='published' and s.status='published' and m.is_active) then
   raise exception 'Choose a medium, add questions, then publish the chapter';
  end if;
 end if;
 elsif TG_TABLE_NAME='mcq_question_sets' then
 if new.status='published' then
  if not exists(select 1 from mcq_questions q where q.question_set_id=new.id) then raise exception 'An empty medium cannot be published'; end if;
 end if;
 end if;
 return new;
end $$;
drop trigger if exists validate_chapter_publication on public.mcq_chapters;
create trigger validate_chapter_publication before insert or update of is_published on public.mcq_chapters for each row execute function public.validate_mcq_publication();
drop trigger if exists validate_set_publication on public.mcq_question_sets;
create trigger validate_set_publication before insert or update of status on public.mcq_question_sets for each row execute function public.validate_mcq_publication();

create or replace function public.admin_publish_chapter(p_id text,p_published boolean) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 perform 1 from mcq_chapters where id=p_id for update;
 if not found then raise exception 'Chapter not found'; end if;
 if p_published then
  if not exists(select 1 from mcq_questions q join mcq_question_sets s on s.id=q.question_set_id join mcq_mediums m on m.id=s.medium_id where q.chapter_id=p_id and m.is_active) then raise exception 'Choose a medium and upload questions before publishing'; end if;
  if exists(select 1 from mcq_questions q join mcq_question_sets s on s.id=q.question_set_id join mcq_mediums m on m.id=s.medium_id where q.chapter_id=p_id and (length(trim(q.question_text))=0 or length(trim(q.option_a))=0 or length(trim(q.option_b))=0 or length(trim(q.option_c))=0 or length(trim(q.option_d))=0 or upper(q.correct_option) not in ('A','B','C','D') or q.language<>m.code or not m.is_active)) then raise exception 'Review incomplete questions and medium before publishing'; end if;
 end if;
 update mcq_questions set status=case when p_published then 'published' else 'draft' end where chapter_id=p_id;
 update mcq_question_sets s set status=case when p_published and exists(select 1 from mcq_questions q where q.question_set_id=s.id) then 'published' else 'draft' end,published_at=case when p_published and exists(select 1 from mcq_questions q where q.question_set_id=s.id) then now() else null end where chapter_id=p_id;
 update mcq_chapters set is_published=p_published where id=p_id;
end $$;

drop policy if exists published_chapter_required on public.mcq_questions;
create policy published_chapter_required on public.mcq_questions as restrictive for select to authenticated using(public.is_admin() or (status='published' and exists(select 1 from public.mcq_chapters c where c.id=chapter_id and c.is_published)));
drop policy if exists published_chapter_required on public.mcq_question_sets;
create policy published_chapter_required on public.mcq_question_sets as restrictive for select to authenticated using(public.is_admin() or (status='published' and exists(select 1 from public.mcq_chapters c where c.id=chapter_id and c.is_published)));

create table if not exists public.announcement_dismissals(
 user_id uuid not null references auth.users(id) on delete cascade,
 announcement_id text not null,created_at timestamptz not null default now(),primary key(user_id,announcement_id));
alter table public.announcement_dismissals enable row level security;
create policy own_dismissals on public.announcement_dismissals for select to authenticated using(user_id=auth.uid());
create policy dismiss_own on public.announcement_dismissals for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.announcements a where a.id::text=announcement_id and a.is_published));
create policy update_own_dismissal on public.announcement_dismissals for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update on public.announcement_dismissals to authenticated;

create table if not exists public.device_push_tokens(
 token text primary key,user_id uuid not null references auth.users(id) on delete cascade,updated_at timestamptz not null default now(),check(token ~ '^(ExponentPushToken|ExpoPushToken)\[.+\]$'));
alter table public.device_push_tokens enable row level security;
create policy own_tokens on public.device_push_tokens for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update,delete on public.device_push_tokens to authenticated;
create or replace function public.register_device_push_token(p_token text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.account_active() then raise exception 'Sign in with an active account'; end if;
 if p_token !~ '^(ExponentPushToken|ExpoPushToken)\[.+\]$' or length(p_token)>256 then raise exception 'Invalid push token'; end if;
 insert into device_push_tokens(token,user_id) values(p_token,auth.uid()) on conflict(token) do update set user_id=auth.uid(),updated_at=now();
end $$;
revoke all on function public.register_device_push_token(text) from public,anon;
grant execute on function public.register_device_push_token(text) to authenticated;
create table if not exists public.announcement_push_jobs(
 id uuid primary key default gen_random_uuid(),announcement_id text not null unique,title text not null,message text not null,
 status text not null default 'pending',attempts int not null default 0,created_at timestamptz not null default now(),leased_at timestamptz,last_error text);
alter table public.announcement_push_jobs enable row level security;
create table if not exists public.announcement_push_deliveries(
 job_id uuid not null references public.announcement_push_jobs(id) on delete cascade,token text not null,status text not null,ticket_id text,primary key(job_id,token));
alter table public.announcement_push_deliveries enable row level security;
create policy admin_job_status on public.announcement_push_jobs for select to authenticated using(public.is_admin());
grant select on public.announcement_push_jobs to authenticated;
create or replace function public.queue_announcement_push() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.is_published and (TG_OP='INSERT' or not old.is_published) then
  insert into announcement_push_jobs(announcement_id,title,message) values(new.id::text,new.title,new.message) on conflict(announcement_id) do nothing;
 end if;
 return new;
end $$;
drop trigger if exists queue_announcement_push on public.announcements;
create trigger queue_announcement_push after insert or update of is_published on public.announcements for each row execute function public.queue_announcement_push();
create or replace function public.claim_announcement_push_jobs() returns setof public.announcement_push_jobs language sql security definer set search_path=public as $$
 update announcement_push_jobs set status='processing',attempts=attempts+1,leased_at=now()
 where id in(select id from announcement_push_jobs where attempts<5 and (status in ('pending','failed') or (status='processing' and leased_at<now()-interval '5 minutes')) order by created_at for update skip locked limit 10) returning *;
$$;
revoke all on function public.claim_announcement_push_jobs() from public,anon,authenticated;
grant execute on function public.claim_announcement_push_jobs() to service_role;
notify pgrst,'reload schema';
commit;
