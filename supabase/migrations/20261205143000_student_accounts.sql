ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'siswa';

ALTER TABLE public.students
  ADD COLUMN auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.is_active_student_owner(p_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.get_user_role()::TEXT = 'siswa'
    AND EXISTS (
      SELECT 1
      FROM public.students s
      WHERE s.id = p_student_id
        AND s.auth_user_id = auth.uid()
        AND s.active
    )
$$;

CREATE OR REPLACE FUNCTION public.get_student_portal_profile()
RETURNS TABLE (
  student_id UUID,
  nis TEXT,
  full_name TEXT,
  class_id UUID,
  class_name TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.get_user_role()::TEXT <> 'siswa' THEN
    RAISE EXCEPTION 'Akses akun siswa diperlukan.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT s.id, s.nis, s.full_name, s.class_id, c.name
  FROM public.students s
  JOIN public.classes c ON c.id = s.class_id
  WHERE s.auth_user_id = auth.uid()
    AND s.active;
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_student_owner(UUID)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_student_owner(UUID)
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_student_portal_profile()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_portal_profile()
  TO authenticated, service_role;

DROP POLICY IF EXISTS classes_select ON public.classes;
CREATE POLICY classes_select ON public.classes
  FOR SELECT USING (
    auth.uid() IS NOT NULL
    AND public.get_user_role()::TEXT <> 'siswa'
  );

CREATE POLICY attendance_select_student ON public.attendance
  FOR SELECT USING (public.is_active_student_owner(student_id));
