-- ==============================================================================
-- TENALI POST: Ensure core exams exist & video RLS policies allow public read
-- Run this ONCE in Supabase SQL Editor (Project: fblqxlvsksomnsciboch)
-- Safe & idempotent (will not delete or overwrite existing rows)
-- ==============================================================================

-- 1. Seed core exam categories required by video_folders.exam_id & videos.exam_id FKs
INSERT INTO public.exams (id, title, description, is_active, sort_order)
VALUES
  ('mts', 'MTS Examination', 'Multi-Tasking Staff (Departmental)', true, 1),
  ('postman', 'Postman & Mail Guard', 'Postman / Mail Guard Cadre Examination', true, 2),
  ('pasa', 'PA / SA Examination', 'Postal Assistant & Sorting Assistant', true, 3),
  ('lgo', 'LGO Examination', 'Lower Grade Official Promotion', true, 4),
  ('inspector', 'Inspector Posts (IP)', 'Departmental Examination for IP Cadre', true, 5)
ON CONFLICT (id) DO NOTHING;

-- 2. Confirm public read access for regular/non-admin users on exams, folders & videos
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.exams, public.video_folders, public.videos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.exams, public.video_folders, public.videos TO authenticated;

ALTER TABLE public.video_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read video_folders" ON public.video_folders;
CREATE POLICY "Public read video_folders"
  ON public.video_folders
  FOR SELECT
  TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "Public read published videos" ON public.videos;
CREATE POLICY "Public read published videos"
  ON public.videos
  FOR SELECT
  TO authenticated, anon
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage video_folders" ON public.video_folders;
CREATE POLICY "Admins manage video_folders"
  ON public.video_folders
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage videos" ON public.videos;
CREATE POLICY "Admins manage videos"
  ON public.videos
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
