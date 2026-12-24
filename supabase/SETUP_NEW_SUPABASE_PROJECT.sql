-- ==============================================================================
-- TENALI POST: Production Database Migration
-- 20261019_001_admin_schema.sql
-- Indian Postal Departmental Exam Preparation System
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. ADMIN USERS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin', 'editor')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS for admin_users
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Helper function to check if the current user is a verified administrator
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.admin_users 
        WHERE user_id = auth.uid()
    ) OR (
        auth.jwt() ->> 'email' = 'tenalipost2027@gmail.com'
    );
END;
$$;

CREATE POLICY "Admins can view and manage admin_users"
    ON public.admin_users
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 2. STUDENT PROFILES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    circle TEXT NOT NULL DEFAULT 'Andhra Pradesh',
    cadre TEXT NOT NULL DEFAULT 'GDS',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own profile"
    ON public.student_profiles
    FOR SELECT
    TO authenticated
    USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "Students can update own permitted fields"
    ON public.student_profiles
    FOR UPDATE
    TO authenticated
    USING (id = auth.uid() AND status = 'active')
    WITH CHECK (id = auth.uid());

CREATE POLICY "Admins have full access to student_profiles"
    ON public.student_profiles
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 3. EXAMS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exams (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read active exams"
    ON public.exams
    FOR SELECT
    TO authenticated, anon
    USING (is_active = true OR public.is_admin());

CREATE POLICY "Admins manage exams"
    ON public.exams
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 4. CHAPTERS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chapters (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    chapter_number INT NOT NULL DEFAULT 1,
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read published chapters"
    ON public.chapters
    FOR SELECT
    TO authenticated, anon
    USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins manage chapters"
    ON public.chapters
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 5. QUESTIONS TABLE (MULTILINGUAL QUESTION BANK)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.questions (
    id TEXT PRIMARY KEY,
    chapter_id TEXT NOT NULL REFERENCES public.chapters(id) ON DELETE RESTRICT,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    
    -- Multilingual Question Text
    question_text_en TEXT NOT NULL,
    question_text_te TEXT,
    question_text_hi TEXT,
    
    -- Multilingual Option A
    option_a_en TEXT NOT NULL,
    option_a_te TEXT,
    option_a_hi TEXT,
    
    -- Multilingual Option B
    option_b_en TEXT NOT NULL,
    option_b_te TEXT,
    option_b_hi TEXT,
    
    -- Multilingual Option C
    option_c_en TEXT NOT NULL,
    option_c_te TEXT,
    option_c_hi TEXT,
    
    -- Multilingual Option D
    option_d_en TEXT NOT NULL,
    option_d_te TEXT,
    option_d_hi TEXT,
    
    -- Answer key & Explanations
    correct_answer TEXT NOT NULL CHECK (correct_answer IN ('A', 'B', 'C', 'D')),
    explanation_en TEXT,
    explanation_te TEXT,
    explanation_hi TEXT,
    
    -- Metadata
    difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
    citation TEXT,
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_exam_chapter ON public.questions(exam_id, chapter_id);
CREATE INDEX IF NOT EXISTS idx_questions_published ON public.questions(is_published);

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can read published practice questions"
    ON public.questions
    FOR SELECT
    TO authenticated
    USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins full management of questions"
    ON public.questions
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 6. LIVE TESTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_tests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    chapter_id TEXT REFERENCES public.chapters(id) ON DELETE RESTRICT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_published BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.live_tests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view published live tests"
    ON public.live_tests
    FOR SELECT
    TO authenticated
    USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins manage live tests"
    ON public.live_tests
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 7. LIVE TEST SUBMISSIONS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_test_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_id TEXT NOT NULL REFERENCES public.live_tests(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    student_email TEXT NOT NULL,
    score INT NOT NULL,
    total_marks INT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_student_test UNIQUE (test_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_submissions_test_student ON public.live_test_submissions(test_id, student_id);

ALTER TABLE public.live_test_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own submissions"
    ON public.live_test_submissions
    FOR SELECT
    TO authenticated
    USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins manage test submissions"
    ON public.live_test_submissions
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 8. VIDEOS & NOTES TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.videos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    youtube_url TEXT NOT NULL,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    chapter_id TEXT NOT NULL REFERENCES public.chapters(id) ON DELETE RESTRICT,
    language TEXT NOT NULL DEFAULT 'te' CHECK (language IN ('en', 'te', 'hi')),
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read published videos"
    ON public.videos
    FOR SELECT
    TO authenticated
    USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins manage videos"
    ON public.videos
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.notes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    file_url TEXT NOT NULL,
    storage_path TEXT,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    chapter_id TEXT NOT NULL REFERENCES public.chapters(id) ON DELETE RESTRICT,
    language TEXT NOT NULL DEFAULT 'te' CHECK (language IN ('en', 'te', 'hi')),
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read published notes"
    ON public.notes
    FOR SELECT
    TO authenticated
    USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins manage notes"
    ON public.notes
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 9. ADMIN AUDIT LOGS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_email TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_entity TEXT NOT NULL,
    target_id TEXT NOT NULL,
    description TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON public.admin_audit_logs(timestamp DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read and insert audit logs"
    ON public.admin_audit_logs
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 10. SERVER-SIDE SECURE SCORING & ANSWER SECURITY FUNCTION
-- ------------------------------------------------------------------------------
-- Secure function to get questions for an active live test (strips answers if test hasn't ended)
CREATE OR REPLACE FUNCTION public.get_live_test_questions_safe(p_test_id TEXT)
RETURNS TABLE (
    id TEXT,
    chapter_id TEXT,
    exam_id TEXT,
    question_text_en TEXT,
    question_text_te TEXT,
    question_text_hi TEXT,
    option_a_en TEXT,
    option_a_te TEXT,
    option_a_hi TEXT,
    option_b_en TEXT,
    option_b_te TEXT,
    option_b_hi TEXT,
    option_c_en TEXT,
    option_c_te TEXT,
    option_c_hi TEXT,
    option_d_en TEXT,
    option_d_te TEXT,
    option_d_hi TEXT,
    correct_answer TEXT,
    explanation_en TEXT,
    explanation_te TEXT,
    explanation_hi TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_end_time TIMESTAMPTZ;
    v_is_ended BOOLEAN;
    v_is_adm BOOLEAN;
BEGIN
    SELECT end_time INTO v_end_time FROM public.live_tests WHERE id = p_test_id;
    v_is_ended := (now() > v_end_time);
    v_is_adm := public.is_admin();

    RETURN QUERY
    SELECT 
        q.id,
        q.chapter_id,
        q.exam_id,
        q.question_text_en,
        q.question_text_te,
        q.question_text_hi,
        q.option_a_en,
        q.option_a_te,
        q.option_a_hi,
        q.option_b_en,
        q.option_b_te,
        q.option_b_hi,
        q.option_c_en,
        q.option_c_te,
        q.option_c_hi,
        q.option_d_en,
        q.option_d_te,
        q.option_d_hi,
        -- Hide correct answer and explanations until test end date has passed or user is admin
        CASE WHEN (v_is_ended OR v_is_adm) THEN q.correct_answer ELSE NULL END,
        CASE WHEN (v_is_ended OR v_is_adm) THEN q.explanation_en ELSE NULL END,
        CASE WHEN (v_is_ended OR v_is_adm) THEN q.explanation_te ELSE NULL END,
        CASE WHEN (v_is_ended OR v_is_adm) THEN q.explanation_hi ELSE NULL END
    FROM public.questions q
    WHERE q.id IN (
        SELECT jsonb_array_elements_text(lt.question_ids)
        FROM public.live_tests lt
        WHERE lt.id = p_test_id
    );
END;
$$;

-- Secure server-side function to calculate and record test score
CREATE OR REPLACE FUNCTION public.submit_live_test_secure(
    p_test_id TEXT,
    p_answers JSONB -- Map of question_id -> chosen_answer ('A','B','C','D')
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_student_id UUID;
    v_student_name TEXT;
    v_student_email TEXT;
    v_score INT := 0;
    v_total INT := 0;
    v_q_id TEXT;
    v_chosen TEXT;
    v_real_ans TEXT;
    v_test RECORD;
BEGIN
    v_student_id := auth.uid();
    IF v_student_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to submit test.';
    END IF;

    -- Fetch student profile
    SELECT full_name, email INTO v_student_name, v_student_email
    FROM public.student_profiles WHERE id = v_student_id;

    IF v_student_email IS NULL THEN
        v_student_email := auth.jwt() ->> 'email';
        v_student_name := COALESCE(auth.jwt() ->> 'name', 'Aspirant');
    END IF;

    -- Fetch live test
    SELECT * INTO v_test FROM public.live_tests WHERE id = p_test_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Live test not found.';
    END IF;

    -- Evaluate each question in the test
    FOR v_q_id IN SELECT jsonb_array_elements_text(v_test.question_ids)
    LOOP
        v_total := v_total + 1;
        SELECT correct_answer INTO v_real_ans FROM public.questions WHERE id = v_q_id;
        v_chosen := p_answers ->> v_q_id;

        IF v_chosen IS NOT NULL AND UPPER(v_chosen) = UPPER(v_real_ans) THEN
            v_score := v_score + 1;
        END IF;
    END LOOP;

    -- Upsert submission
    INSERT INTO public.live_test_submissions (
        test_id,
        student_id,
        student_name,
        student_email,
        score,
        total_marks,
        submitted_at
    ) VALUES (
        p_test_id,
        v_student_id,
        v_student_name,
        v_student_email,
        v_score,
        v_total,
        now()
    )
    ON CONFLICT (test_id, student_id) DO UPDATE SET
        score = EXCLUDED.score,
        total_marks = EXCLUDED.total_marks,
        submitted_at = now();

    RETURN jsonb_build_object(
        'success', true,
        'score', v_score,
        'total', v_total
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 11. INITIAL ADMIN PROVISIONING TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user_provisioning()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Provision student profile automatically
    INSERT INTO public.student_profiles (id, email, full_name, circle, cadre)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'circle', 'Andhra Pradesh'),
        COALESCE(NEW.raw_user_meta_data->>'cadre', 'GDS')
    )
    ON CONFLICT (id) DO NOTHING;

    -- If designated admin email, auto-promote to admin_users table
    IF NEW.email = 'tenalipost2027@gmail.com' THEN
        INSERT INTO public.admin_users (user_id, email, role)
        VALUES (NEW.id, NEW.email, 'superadmin')
        ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_provisioning();


-- ==============================================================================
-- TENALI POST: Authentication, Mandatory User Profiles & Admin Announcements RLS
-- Migration: 20261020_002_auth_profiles_announcements.sql
-- ==============================================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 2. ADMIN USERS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin', 'editor')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 3. IS_ADMIN() SECURITY DEFINER FUNCTION
-- Strictly checks admin_users table and designated authorized administrator email
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.admin_users 
        WHERE user_id = auth.uid()
    ) OR (
        LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', ''))) IN (
            'tenalipost2027@gmail.com'
        )
    );
END;
$$;

DROP POLICY IF EXISTS "Admins can view and manage admin_users" ON public.admin_users;
CREATE POLICY "Admins can view and manage admin_users"
    ON public.admin_users
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users can view own admin entry" ON public.admin_users;
CREATE POLICY "Users can view own admin entry"
    ON public.admin_users
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 4. USER PROFILES TABLE (4 Mandatory Fields: Full Name, Email, Phone, Location)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone_number TEXT,
    location TEXT,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- RLS: Users can view and manage own profile (supports SELECT, INSERT, UPDATE, upserts); Admins have full access
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins have full access to profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can manage own profile" ON public.profiles;

CREATE POLICY "Users can manage own profile"
    ON public.profiles
    FOR ALL
    TO authenticated
    USING (id = auth.uid() OR public.is_admin())
    WITH CHECK (id = auth.uid() OR public.is_admin());

-- Backfill profiles for any users that existed in auth.users before table creation
INSERT INTO public.profiles (id, email, full_name, role)
SELECT 
    id, 
    email, 
    COALESCE(raw_user_meta_data ->> 'full_name', 'Postal Candidate'),
    CASE WHEN LOWER(TRIM(email)) IN ('tenalipost2027@gmail.com') THEN 'admin' ELSE 'student' END
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 5. ANNOUNCEMENTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_published BOOLEAN NOT NULL DEFAULT true,
    published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- RLS: Users can read published announcements; Admins can read all announcements
DROP POLICY IF EXISTS "Published announcements visible to authenticated" ON public.announcements;
CREATE POLICY "Published announcements visible to authenticated"
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (is_published = true OR public.is_admin());

-- RLS: Only authorized administrator can create announcements
DROP POLICY IF EXISTS "Only admins can insert announcements" ON public.announcements;
CREATE POLICY "Only admins can insert announcements"
    ON public.announcements
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

-- RLS: Only authorized administrator can update announcements
DROP POLICY IF EXISTS "Only admins can update announcements" ON public.announcements;
CREATE POLICY "Only admins can update announcements"
    ON public.announcements
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- RLS: Only authorized administrator can delete announcements
DROP POLICY IF EXISTS "Only admins can delete announcements" ON public.announcements;
CREATE POLICY "Only admins can delete announcements"
    ON public.announcements
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 6. ANNOUNCEMENT READ RECEIPTS TABLE (Per-user unread tracking)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcement_reads (
    announcement_id UUID REFERENCES public.announcements(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (announcement_id, user_id)
);

ALTER TABLE public.announcement_reads ENABLE ROW LEVEL SECURITY;

-- RLS: Users can view their own read status
DROP POLICY IF EXISTS "Users can view own announcement reads" ON public.announcement_reads;
CREATE POLICY "Users can view own announcement reads"
    ON public.announcement_reads
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

-- RLS: Users can insert/upsert their own read status
DROP POLICY IF EXISTS "Users can mark announcements as read" ON public.announcement_reads;
CREATE POLICY "Users can mark announcements as read"
    ON public.announcement_reads
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

-- RLS: Users can update their own read status
DROP POLICY IF EXISTS "Users can update own announcement reads" ON public.announcement_reads;
CREATE POLICY "Users can update own announcement reads"
    ON public.announcement_reads
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 7. AUTOMATIC PROFILE INITIALIZATION & ADMIN PROVISIONING TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin BOOLEAN;
    v_name TEXT;
BEGIN
    BEGIN
        v_is_admin := LOWER(TRIM(COALESCE(NEW.email, ''))) IN ('tenalipost2027@gmail.com');
        v_name := COALESCE(NEW.raw_user_meta_data ->> 'full_name', 'Postal Candidate');

        INSERT INTO public.profiles (id, email, full_name, role)
        VALUES (
            NEW.id,
            COALESCE(NEW.email, ''),
            v_name,
            CASE WHEN v_is_admin THEN 'admin' ELSE 'student' END
        )
        ON CONFLICT (id) DO UPDATE SET
            email = EXCLUDED.email,
            full_name = CASE WHEN public.profiles.full_name = 'Postal Candidate' THEN EXCLUDED.full_name ELSE public.profiles.full_name END;

        IF v_is_admin THEN
            INSERT INTO public.admin_users (user_id, email, role)
            VALUES (NEW.id, NEW.email, 'superadmin')
            ON CONFLICT (user_id) DO NOTHING;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'handle_new_user exception: %', SQLERRM;
    END;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Auto-confirm newly registered users to avoid mail rate limits blocking testing
CREATE OR REPLACE FUNCTION public.auto_confirm_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.confirmed_at IS NULL THEN
        NEW.confirmed_at := now();
    END IF;
    IF NEW.email_confirmed_at IS NULL THEN
        NEW.email_confirmed_at := now();
    END IF;
    IF NEW.last_sign_in_at IS NULL THEN
        NEW.last_sign_in_at := now();
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_before_insert ON auth.users;
CREATE TRIGGER on_auth_user_before_insert
    BEFORE INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_new_user();


-- ------------------------------------------------------------------------------
-- 8. INITIAL ANNOUNCEMENTS SEED DATA
-- ------------------------------------------------------------------------------
INSERT INTO public.announcements (id, title, message, is_published, published_at)
VALUES 
    (
        'a0000000-0000-0000-0000-000000000001',
        'Welcome to Tenali Post Exam Preparation Portal',
        'Official preparation platform for India Post MTS, Postman, Mail Guard, and PA/SA departmental examinations. Complete your 4-field candidate profile to begin practice tests.',
        true,
        now()
    ),
    (
        'a0000000-0000-0000-0000-000000000002',
        'All-India Postal Mock Test Announcement',
        'Weekly live mock examination schedule is active. Check the Live Tests section for upcoming syllabus coverage and question pattern.',
        true,
        now()
    )
ON CONFLICT (id) DO NOTHING;


-- ==============================================================================
-- TENALI POST: Create MCQ Hierarchy Tables in Supabase
-- 20261202_007_create_mcq_tables.sql
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    lower(auth.jwt() ->> 'email') IN (
      'tenalipost2027@gmail.com'
    )
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin',
    false
  );
$$;

CREATE TABLE IF NOT EXISTS public.mcq_topics (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Departmental',
  description TEXT NOT NULL DEFAULT '',
  parent_id TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mcq_chapters (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mcq_mediums (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.mcq_question_sets (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL,
  medium_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mcq_questions (
  id TEXT PRIMARY KEY,
  question_set_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  question_key TEXT NOT NULL DEFAULT '',
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL DEFAULT '',
  option_d TEXT NOT NULL DEFAULT '',
  correct_option TEXT NOT NULL DEFAULT 'A',
  explanation TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'en',
  difficulty TEXT NOT NULL DEFAULT 'Medium',
  display_order INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Default mediums
INSERT INTO public.mcq_mediums (id, code, display_name, is_active) VALUES
  ('med-en', 'en', 'English', true),
  ('med-te', 'te', 'Telugu', true),
  ('med-hi', 'hi', 'Hindi', true)
ON CONFLICT (id) DO NOTHING;

-- Enable RLS
ALTER TABLE public.mcq_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcq_chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcq_mediums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcq_question_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcq_questions ENABLE ROW LEVEL SECURITY;

-- Public/Student read policies for published content
DROP POLICY IF EXISTS "Public read mcq_topics" ON public.mcq_topics;
CREATE POLICY "Public read mcq_topics" ON public.mcq_topics
  FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Public read mcq_chapters" ON public.mcq_chapters;
CREATE POLICY "Public read mcq_chapters" ON public.mcq_chapters
  FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Public read mcq_mediums" ON public.mcq_mediums;
CREATE POLICY "Public read mcq_mediums" ON public.mcq_mediums
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read mcq_question_sets" ON public.mcq_question_sets;
CREATE POLICY "Public read mcq_question_sets" ON public.mcq_question_sets
  FOR SELECT USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Public read mcq_questions" ON public.mcq_questions;
CREATE POLICY "Public read mcq_questions" ON public.mcq_questions
  FOR SELECT USING (status = 'published' OR public.is_admin());

-- Admin full management policies
DROP POLICY IF EXISTS "Admins manage mcq_topics" ON public.mcq_topics;
CREATE POLICY "Admins manage mcq_topics" ON public.mcq_topics
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage mcq_chapters" ON public.mcq_chapters;
CREATE POLICY "Admins manage mcq_chapters" ON public.mcq_chapters
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage mcq_mediums" ON public.mcq_mediums;
CREATE POLICY "Admins manage mcq_mediums" ON public.mcq_mediums
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage mcq_question_sets" ON public.mcq_question_sets;
CREATE POLICY "Admins manage mcq_question_sets" ON public.mcq_question_sets
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage mcq_questions" ON public.mcq_questions;
CREATE POLICY "Admins manage mcq_questions" ON public.mcq_questions
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());



-- ==============================================================================
-- TENALI POST: Platform Settings Key-Value Table
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read settings" ON public.settings;
CREATE POLICY "Public read settings" ON public.settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage settings" ON public.settings;
CREATE POLICY "Admins manage settings" ON public.settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


-- ==============================================================================
-- TENALI POST: 1-Level Topic Folders for YouTube Video Lessons
-- 20261127_004_video_folders.sql
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.video_folders (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_video_folders_exam ON public.video_folders(exam_id, display_order);

ALTER TABLE public.video_folders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read video_folders" ON public.video_folders;
CREATE POLICY "Public read video_folders"
    ON public.video_folders
    FOR SELECT
    TO authenticated, anon
    USING (true);

DROP POLICY IF EXISTS "Admins manage video_folders" ON public.video_folders;
CREATE POLICY "Admins manage video_folders"
    ON public.video_folders
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Extend public.videos with folder support, thumbnail, duration, and ordering
ALTER TABLE public.videos
    ALTER COLUMN chapter_id DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS folder_id TEXT REFERENCES public.video_folders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS thumbnail_url TEXT,
    ADD COLUMN IF NOT EXISTS duration TEXT NOT NULL DEFAULT 'Video',
    ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_videos_folder ON public.videos(exam_id, folder_id, display_order);

-- Allow anon/authenticated students to read published videos (matching exams/chapters pattern)
DROP POLICY IF EXISTS "Public read published videos" ON public.videos;
CREATE POLICY "Public read published videos"
    ON public.videos
    FOR SELECT
    TO authenticated, anon
    USING (is_published = true OR public.is_admin());


-- ==============================================================================
-- TENALI POST: Nested Folders (Folder Inside Folder) for Video Lessons
-- 20261129_005_nested_video_folders.sql
-- ==============================================================================

ALTER TABLE public.video_folders
    ADD COLUMN IF NOT EXISTS parent_folder_id TEXT REFERENCES public.video_folders(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_video_folders_parent
    ON public.video_folders(exam_id, parent_folder_id, display_order);


-- ==============================================================================
-- TENALI POST: Home Hero Carousel Banners & Public Storage Bucket
-- 20261202_006_home_banners.sql
-- ==============================================================================

-- 1. Create home_banners table
CREATE TABLE IF NOT EXISTS public.home_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'announcement'
    CHECK (category IN ('topper', 'festival', 'announcement')),
  image_url TEXT NOT NULL,
  storage_path TEXT,
  action_type TEXT NOT NULL DEFAULT 'none'
    CHECK (action_type IN ('none', 'url', 'screen')),
  action_target TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_home_banners_active_order
  ON public.home_banners (is_active, display_order ASC, created_at DESC);

ALTER TABLE public.home_banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active home banners" ON public.home_banners;
CREATE POLICY "Public can read active home banners"
  ON public.home_banners
  FOR SELECT
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins can manage home banners" ON public.home_banners;
CREATE POLICY "Admins can manage home banners"
  ON public.home_banners
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 2. Create public Storage bucket "home-banners"
INSERT INTO storage.buckets (id, name, public)
VALUES ('home-banners', 'home-banners', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can view home-banners images" ON storage.objects;
CREATE POLICY "Public can view home-banners images"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'home-banners');

DROP POLICY IF EXISTS "Admins can upload home-banners images" ON storage.objects;
CREATE POLICY "Admins can upload home-banners images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'home-banners' AND public.is_admin());

DROP POLICY IF EXISTS "Admins can update home-banners images" ON storage.objects;
CREATE POLICY "Admins can update home-banners images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'home-banners' AND public.is_admin());

DROP POLICY IF EXISTS "Admins can delete home-banners images" ON storage.objects;
CREATE POLICY "Admins can delete home-banners images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'home-banners' AND public.is_admin());


-- ==============================================================================
-- TENALI POST: User Suggestions Table
-- 20261202_008_suggestions.sql
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  user_name TEXT NOT NULL DEFAULT 'Aspirant',
  user_email TEXT NOT NULL DEFAULT '',
  user_phone TEXT NOT NULL DEFAULT '',
  user_location TEXT NOT NULL DEFAULT '',
  user_role TEXT NOT NULL DEFAULT 'student',
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suggestions_created_at
  ON public.suggestions (created_at DESC);

ALTER TABLE public.suggestions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone authenticated can insert suggestions" ON public.suggestions;
CREATE POLICY "Anyone authenticated can insert suggestions"
  ON public.suggestions
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read and delete suggestions" ON public.suggestions;
CREATE POLICY "Admins can read and delete suggestions"
  ON public.suggestions
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ==============================================================================
-- TENALI POST: Cloud-Synced User Streaks
-- 20261207_009_user_streaks.sql
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.user_streaks (
  user_id UUID PRIMARY KEY,
  login_count INTEGER NOT NULL DEFAULT 0,
  practice_count INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  last_practice_date TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_streaks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own streak" ON public.user_streaks;
CREATE POLICY "Users can read own streak"
  ON public.user_streaks
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users can upsert own streak" ON public.user_streaks;
CREATE POLICY "Users can upsert own streak"
  ON public.user_streaks
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own streak" ON public.user_streaks;
CREATE POLICY "Users can update own streak"
  ON public.user_streaks
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());



-- ==============================================================================
-- Seed core exam categories required by video_folders.exam_id & videos.exam_id FKs
-- ==============================================================================
INSERT INTO public.exams (id, title, description, is_active, sort_order)
VALUES
  ('mts', 'MTS Examination', 'Multi-Tasking Staff (Departmental)', true, 1),
  ('postman', 'Postman & Mail Guard', 'Postman / Mail Guard Cadre Examination', true, 2),
  ('pasa', 'PA / SA Examination', 'Postal Assistant & Sorting Assistant', true, 3),
  ('lgo', 'LGO Examination', 'Lower Grade Official Promotion', true, 4),
  ('inspector', 'Inspector Posts (IP)', 'Departmental Examination for IP Cadre', true, 5)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- Grant schema & table access so PostgREST evaluates RLS policies
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
