CREATE TABLE public.attendance_correction_request_reads (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL
    REFERENCES public.attendance_correction_requests(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id)
);

ALTER TABLE public.attendance_correction_request_reads
  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.attendance_correction_request_reads
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT
  ON public.attendance_correction_request_reads
  TO authenticated;

CREATE POLICY correction_request_reads_select_own
  ON public.attendance_correction_request_reads
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY correction_request_reads_insert_assigned_staff
  ON public.attendance_correction_request_reads
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_assigned_staff_for_correction(request_id)
  );
