CREATE POLICY class_schedules_select_assigned_teacher
  ON public.class_schedules
  FOR SELECT
  USING (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND public.is_homeroom_of(class_id)
  );

CREATE POLICY class_schedules_insert_assigned_teacher
  ON public.class_schedules
  FOR INSERT
  WITH CHECK (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND public.is_homeroom_of(class_id)
  );

CREATE POLICY class_schedules_update_assigned_teacher
  ON public.class_schedules
  FOR UPDATE
  USING (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND public.is_homeroom_of(class_id)
  )
  WITH CHECK (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND public.is_homeroom_of(class_id)
  );

CREATE POLICY class_schedules_delete_assigned_teacher
  ON public.class_schedules
  FOR DELETE
  USING (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND public.is_homeroom_of(class_id)
  );
