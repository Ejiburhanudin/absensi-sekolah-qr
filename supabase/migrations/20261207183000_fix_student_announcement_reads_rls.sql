DROP POLICY IF EXISTS student_announcement_reads_insert_visible
  ON public.student_announcement_reads;

CREATE POLICY student_announcement_reads_insert_visible
  ON public.student_announcement_reads
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_student_owner(student_id)
    AND EXISTS (
      SELECT 1
      FROM public.school_announcements AS a
      WHERE a.id = student_announcement_reads.announcement_id
        AND a.published
        AND (
          a.target_class_id IS NULL
          OR public.is_active_student_class_owner(a.target_class_id)
        )
    )
  );
