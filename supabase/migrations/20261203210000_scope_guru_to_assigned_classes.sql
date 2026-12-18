DROP POLICY IF EXISTS students_select_guru ON public.students;
CREATE POLICY students_select_guru ON public.students
  FOR SELECT USING (
    public.get_user_role() = 'guru'
    AND public.is_homeroom_of(class_id)
  );

DROP POLICY IF EXISTS attendance_select_guru ON public.attendance;
CREATE POLICY attendance_select_guru ON public.attendance
  FOR SELECT USING (
    public.get_user_role() = 'guru'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id
        AND public.is_homeroom_of(s.class_id)
    )
  );

CREATE POLICY attendance_insert_guru ON public.attendance
  FOR INSERT WITH CHECK (
    public.get_user_role() = 'guru'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id
        AND public.is_homeroom_of(s.class_id)
    )
  );

CREATE POLICY attendance_update_guru ON public.attendance
  FOR UPDATE USING (
    public.get_user_role() = 'guru'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id
        AND public.is_homeroom_of(s.class_id)
    )
  )
  WITH CHECK (
    public.get_user_role() = 'guru'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id
        AND public.is_homeroom_of(s.class_id)
    )
  );

CREATE OR REPLACE FUNCTION public.assert_attendance_report_scope(p_class_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role public.app_role := public.get_user_role();
BEGIN
  IF auth.uid() IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.' USING ERRCODE = '42501';
  END IF;
  IF v_role NOT IN ('admin', 'guru', 'wali_kelas') THEN
    RAISE EXCEPTION 'Akses laporan ditolak.' USING ERRCODE = '42501';
  END IF;
  IF v_role IN ('guru', 'wali_kelas')
     AND (p_class_id IS NULL OR NOT public.is_homeroom_of(p_class_id)) THEN
    RAISE EXCEPTION 'Anda hanya dapat melihat laporan kelas yang ditugaskan.' USING ERRCODE = '42501';
  END IF;
END;
$$;
