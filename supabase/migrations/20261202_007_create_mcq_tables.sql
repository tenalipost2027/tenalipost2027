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
