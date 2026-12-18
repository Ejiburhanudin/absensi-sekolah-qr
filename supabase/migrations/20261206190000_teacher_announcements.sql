CREATE POLICY school_announcements_select_assigned_staff
  ON public.school_announcements
  FOR SELECT TO authenticated
  USING (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND (
      created_by = auth.uid()
      OR (
        published
        AND (
          target_class_id IS NULL
          OR public.is_homeroom_of(target_class_id)
        )
      )
    )
  );

CREATE POLICY school_announcements_insert_assigned_staff
  ON public.school_announcements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND created_by = auth.uid()
    AND target_class_id IS NOT NULL
    AND public.is_homeroom_of(target_class_id)
  );

CREATE POLICY school_announcements_update_own_assigned
  ON public.school_announcements
  FOR UPDATE TO authenticated
  USING (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND created_by = auth.uid()
    AND target_class_id IS NOT NULL
    AND public.is_homeroom_of(target_class_id)
  )
  WITH CHECK (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND created_by = auth.uid()
    AND target_class_id IS NOT NULL
    AND public.is_homeroom_of(target_class_id)
  );

CREATE POLICY school_announcements_delete_own_assigned
  ON public.school_announcements
  FOR DELETE TO authenticated
  USING (
    public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND created_by = auth.uid()
    AND target_class_id IS NOT NULL
    AND public.is_homeroom_of(target_class_id)
  );
