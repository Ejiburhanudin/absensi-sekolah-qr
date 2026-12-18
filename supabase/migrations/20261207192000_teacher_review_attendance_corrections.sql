CREATE OR REPLACE FUNCTION public.is_assigned_staff_for_correction(
  p_request_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.get_user_role()::TEXT IN ('guru', 'wali_kelas')
    AND EXISTS (
      SELECT 1
      FROM public.attendance_correction_requests AS r
      JOIN public.attendance AS a ON a.id = r.attendance_id
      JOIN public.students AS s ON s.id = a.student_id
      WHERE r.id = p_request_id
        AND public.is_homeroom_of(s.class_id)
    )
$$;

REVOKE ALL ON FUNCTION public.is_assigned_staff_for_correction(UUID)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_assigned_staff_for_correction(UUID)
  TO authenticated;

DROP POLICY IF EXISTS correction_requests_select_assigned_staff
  ON public.attendance_correction_requests;
CREATE POLICY correction_requests_select_assigned_staff
  ON public.attendance_correction_requests
  FOR SELECT TO authenticated
  USING (public.is_assigned_staff_for_correction(id));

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
  v_role TEXT := public.get_user_role()::TEXT;
  v_response TEXT := NULLIF(btrim(p_admin_response), '');
BEGIN
  IF auth.uid() IS NULL OR v_role IS NULL
    OR v_role NOT IN ('admin', 'guru', 'wali_kelas') THEN
    RAISE EXCEPTION 'Akses peninjau diperlukan.'
      USING ERRCODE = '42501';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan permintaan tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF v_response IS NOT NULL AND char_length(v_response) > 1000 THEN
    RAISE EXCEPTION 'Catatan untuk siswa terlalu panjang.'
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

  IF v_role <> 'admin'
    AND NOT public.is_assigned_staff_for_correction(v_request.id) THEN
    RAISE EXCEPTION 'Permintaan ini bukan dari kelas yang ditugaskan.'
      USING ERRCODE = '42501';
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
