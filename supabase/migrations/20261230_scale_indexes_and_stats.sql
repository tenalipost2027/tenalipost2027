-- ==============================================================================
-- TENALI POST: 5,000+ Concurrent User Scale Indexes & Aggregate Count RPCs
-- 20261230_scale_indexes_and_stats.sql
-- Safe & idempotent: does not delete or modify any existing rows or policies.
-- Run this once in Supabase SQL Editor.
-- ==============================================================================

begin;

-- 1. Hot-path indexes to cut Disk IO and sequential scans under concurrent load
create index if not exists idx_mcq_chapters_topic_pub_order
  on public.mcq_chapters (topic_id, is_published, display_order);

create index if not exists idx_mcq_question_sets_chapter_status
  on public.mcq_question_sets (chapter_id, status);

create index if not exists idx_mcq_questions_chapter_lang_status_order
  on public.mcq_questions (chapter_id, language, status, display_order);

create index if not exists idx_mcq_questions_set_order
  on public.mcq_questions (question_set_id, display_order);

create index if not exists idx_lms_live_tests_folder_status
  on public.lms_live_tests (folder_id, status, created_at desc);

create index if not exists idx_live_test_questions_test_order
  on public.live_test_questions (test_id, display_order);

create index if not exists idx_lms_live_test_subs_user_submitted
  on public.lms_live_test_submissions (user_id, submitted_at desc);

create index if not exists idx_lms_live_test_subs_test_rank
  on public.lms_live_test_submissions (test_id, marks_obtained desc, percentage desc, submitted_at asc);

create index if not exists idx_pdf_materials_folder_pub_created
  on public.pdf_materials (folder_id, is_published, created_at desc);

create index if not exists idx_videos_pub_exam_order
  on public.videos (is_published, exam_id, display_order);

create index if not exists idx_announcements_pub_published_at
  on public.announcements (is_published, published_at desc);

create index if not exists idx_announcement_reads_user
  on public.announcement_reads (user_id);

create index if not exists idx_profiles_role_created
  on public.profiles (role, created_at desc);

create index if not exists idx_admin_audit_logs_timestamp
  on public.admin_audit_logs (timestamp desc);

-- 2. Single-query Admin Overview totals (replaces 10 separate COUNT(*) requests)
create or replace function public.get_admin_overview_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mcqs bigint := 0;
  v_mcqs_pub bigint := 0;
  v_videos bigint := 0;
  v_videos_pub bigint := 0;
  v_pdfs bigint := 0;
  v_pdfs_pub bigint := 0;
  v_tests bigint := 0;
  v_tests_pub bigint := 0;
  v_tests_draft bigint := 0;
  v_students bigint := 0;
begin
  if not public.is_admin() then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select count(*), count(*) filter (where status = 'published')
    into v_mcqs, v_mcqs_pub
    from public.mcq_questions;

  select count(*), count(*) filter (where is_published = true)
    into v_videos, v_videos_pub
    from public.videos;

  select count(*), count(*) filter (where is_published = true)
    into v_pdfs, v_pdfs_pub
    from public.pdf_materials;

  select
    count(*),
    count(*) filter (where status = 'published'),
    count(*) filter (where status = 'draft')
    into v_tests, v_tests_pub, v_tests_draft
    from public.lms_live_tests;

  select count(*)
    into v_students
    from public.profiles
    where role = 'student'
      and lower(coalesce(email, '')) <> 'tenalipost2027@gmail.com';

  return jsonb_build_object(
    'mcqs', v_mcqs,
    'videos', v_videos,
    'pdfs', v_pdfs,
    'tests', v_tests,
    'students', v_students,
    'published', v_mcqs_pub + v_videos_pub + v_pdfs_pub + v_tests_pub,
    'drafts', (v_mcqs - v_mcqs_pub) + (v_videos - v_videos_pub) + (v_pdfs - v_pdfs_pub) + v_tests_draft
  );
end;
$$;

-- 3. Lightweight MCQ topic counts (avoids sending full question rows to students)
create or replace function public.get_topic_question_counts(p_published_only boolean default true)
returns table (
  topic_id text,
  chapter_count bigint,
  question_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_pub_only boolean := coalesce(p_published_only, true) or not public.is_admin();
begin
  if not public.account_active() then
    raise exception 'Sign in with an active account' using errcode = '42501';
  end if;

  return query
  with visible_chapters as (
    select c.id, c.topic_id
    from public.mcq_chapters c
    where not v_pub_only or c.is_published = true
  ),
  chapter_totals as (
    select vc.topic_id, count(*)::bigint as ch_count
    from visible_chapters vc
    group by vc.topic_id
  ),
  question_totals as (
    select vc.topic_id, count(q.id)::bigint as q_count
    from visible_chapters vc
    join public.mcq_questions q on q.chapter_id = vc.id
    where not v_pub_only or q.status = 'published'
    group by vc.topic_id
  )
  select
    t.id::text as topic_id,
    coalesce(ct.ch_count, 0)::bigint as chapter_count,
    coalesce(qt.q_count, 0)::bigint as question_count
  from public.mcq_topics t
  left join chapter_totals ct on ct.topic_id = t.id
  left join question_totals qt on qt.topic_id = t.id
  where not v_pub_only or t.is_published = true;
end;
$$;

-- 4. Lightweight Live Test question counts (avoids sending full test questions on list screens)
create or replace function public.get_live_test_question_counts()
returns table (
  test_id text,
  question_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.account_active() then
    raise exception 'Sign in with an active account' using errcode = '42501';
  end if;

  return query
  select
    t.id::text as test_id,
    count(q.id)::bigint as question_count
  from public.lms_live_tests t
  left join public.live_test_questions q on q.test_id = t.id
  where public.is_admin() or t.status in ('published', 'closed')
  group by t.id;
end;
$$;

revoke all on function public.get_admin_overview_counts() from public, anon;
revoke all on function public.get_topic_question_counts(boolean) from public, anon;
revoke all on function public.get_live_test_question_counts() from public, anon;

grant execute on function public.get_admin_overview_counts() to authenticated;
grant execute on function public.get_topic_question_counts(boolean) to authenticated;
grant execute on function public.get_live_test_question_counts() to authenticated;

notify pgrst, 'reload schema';

commit;
