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
      'tenaliexampublishers26@gmail.com',
      'tenaliexamspublishers26@gmail.com'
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
