CREATE TABLE public.student_announcement_reads (
  student_id UUID NOT NULL
    REFERENCES public.students(id) ON DELETE CASCADE,
  announcement_id UUID NOT NULL
    REFERENCES public.school_announcements(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, announcement_id)
);

ALTER TABLE public.student_announcement_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_announcement_reads
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.student_announcement_reads TO authenticated;

CREATE POLICY student_announcement_reads_select_own
  ON public.student_announcement_reads
  FOR SELECT TO authenticated
  USING (public.is_active_student_owner(student_id));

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
