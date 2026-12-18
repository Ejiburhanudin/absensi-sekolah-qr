CREATE TABLE public.attendance_correction_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL
    REFERENCES public.attendance(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  original_status public.attendance_status NOT NULL,
  requested_status public.attendance_status NOT NULL,
  reason TEXT NOT NULL
    CHECK (char_length(btrim(reason)) BETWEEN 10 AND 1000),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_response TEXT
    CHECK (admin_response IS NULL OR char_length(admin_response) <= 1000),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT correction_review_timestamp_check CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (status <> 'pending' AND reviewed_at IS NOT NULL)
  )
);

CREATE INDEX idx_correction_requests_status_created
  ON public.attendance_correction_requests(status, created_at DESC);
CREATE UNIQUE INDEX idx_correction_requests_one_pending_per_attendance
  ON public.attendance_correction_requests(attendance_id)
  WHERE status = 'pending';

ALTER TABLE public.attendance_correction_requests
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.attendance_correction_requests
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.attendance_correction_requests
  TO authenticated;
GRANT INSERT (
  attendance_id,
  attendance_date,
  original_status,
  requested_status,
  reason
) ON public.attendance_correction_requests TO authenticated;
GRANT ALL ON public.attendance_correction_requests
  TO service_role;

CREATE POLICY correction_requests_select
  ON public.attendance_correction_requests
  FOR SELECT
  USING (
    public.get_user_role()::TEXT = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.attendance a
      WHERE a.id = attendance_correction_requests.attendance_id
        AND public.is_active_student_owner(a.student_id)
    )
  );

CREATE POLICY correction_requests_insert_student
  ON public.attendance_correction_requests
  FOR INSERT
  WITH CHECK (
    status = 'pending'
    AND admin_response IS NULL
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.attendance a
      WHERE a.id = attendance_correction_requests.attendance_id
        AND a.date = attendance_correction_requests.attendance_date
        AND a.status = attendance_correction_requests.original_status
        AND a.status <> attendance_correction_requests.requested_status
        AND public.is_active_student_owner(a.student_id)
    )
  );

CREATE OR REPLACE FUNCTION public.review_attendance_correction_request(
  p_request_id UUID,
  p_decision TEXT,
  p_admin_response TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request public.attendance_correction_requests%ROWTYPE;
  v_response TEXT := NULLIF(btrim(p_admin_response), '');
BEGIN
  IF public.get_user_role()::TEXT <> 'admin' THEN
    RAISE EXCEPTION 'Akses administrator diperlukan.'
      USING ERRCODE = '42501';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan permintaan tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF v_response IS NOT NULL AND char_length(v_response) > 1000 THEN
    RAISE EXCEPTION 'Catatan admin terlalu panjang.'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_request
  FROM public.attendance_correction_requests
  WHERE id = p_request_id
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Permintaan tidak ditemukan atau sudah ditinjau.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_decision = 'approved' THEN
    UPDATE public.attendance
    SET
      status = v_request.requested_status,
      note = concat_ws(
        E'\n',
        NULLIF(note, ''),
        'Koreksi disetujui: ' || v_request.reason
      )
    WHERE id = v_request.attendance_id
      AND status = v_request.original_status;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Status absensi berubah sejak permintaan diajukan.'
        USING ERRCODE = 'P0002';
    END IF;
  END IF;

  UPDATE public.attendance_correction_requests
  SET
    status = p_decision,
    admin_response = v_response,
    reviewed_by = auth.uid(),
    reviewed_at = now()
  WHERE id = v_request.id;

  RETURN v_request.id;
END;
$$;

REVOKE ALL ON FUNCTION public.review_attendance_correction_request(UUID, TEXT, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_attendance_correction_request(UUID, TEXT, TEXT)
  TO authenticated;
