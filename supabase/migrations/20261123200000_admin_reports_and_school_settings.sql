ALTER TABLE public.attendance_settings
  ADD COLUMN IF NOT EXISTS school_name TEXT NOT NULL DEFAULT 'SMP NEGERI 1 INDONESIA',
  ADD COLUMN IF NOT EXISTS principal_name TEXT NOT NULL DEFAULT '';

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
  IF v_role = 'wali_kelas'
     AND (p_class_id IS NULL OR NOT public.is_homeroom_of(p_class_id)) THEN
    RAISE EXCEPTION 'Anda hanya dapat melihat laporan kelas binaan.' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.assert_attendance_report_period(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_matching_years INTEGER;
BEGIN
  IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
    RAISE EXCEPTION 'Rentang tanggal laporan tidak valid.' USING ERRCODE = '22007';
  END IF;
  IF p_end_date - p_start_date + 1 > 366 THEN
    RAISE EXCEPTION 'Ekspor maksimal satu tahun ajaran (366 hari).' USING ERRCODE = '22023';
  END IF;
  SELECT COUNT(*)::INTEGER
  INTO v_matching_years
  FROM public.academic_years ay
  WHERE ay.start_date <= p_start_date
    AND ay.end_date >= p_end_date;
  IF v_matching_years = 0 THEN
    RAISE EXCEPTION 'Rentang tanggal harus berada dalam satu tahun ajaran.' USING ERRCODE = '22023';
  END IF;
  IF v_matching_years > 1 THEN
    RAISE EXCEPTION 'Rentang tanggal cocok dengan lebih dari satu tahun ajaran.' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_attendance_summary(p_date DATE)
RETURNS TABLE (
  total_students BIGINT,
  hadir BIGINT,
  terlambat BIGINT,
  izin BIGINT,
  sakit BIGINT,
  alpa BIGINT,
  belum_scan BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.get_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Akses admin diperlukan.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    COUNT(s.id),
    COUNT(a.id) FILTER (WHERE a.status = 'hadir'),
    COUNT(a.id) FILTER (WHERE a.status = 'terlambat'),
    COUNT(a.id) FILTER (WHERE a.status = 'izin'),
    COUNT(a.id) FILTER (WHERE a.status = 'sakit'),
    COUNT(a.id) FILTER (WHERE a.status = 'alpa'),
    COUNT(s.id) FILTER (WHERE a.id IS NULL)
  FROM public.students s
  JOIN public.classes c ON c.id = s.class_id
  JOIN public.academic_years ay ON ay.id = c.academic_year_id AND ay.is_active
  LEFT JOIN public.attendance a
    ON a.student_id = s.id AND a.date = p_date
  WHERE s.active;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_class_attendance(p_date DATE)
RETURNS TABLE (
  class_id UUID,
  class_name TEXT,
  total_students BIGINT,
  hadir BIGINT,
  terlambat BIGINT,
  izin BIGINT,
  sakit BIGINT,
  alpa BIGINT,
  attendance_percentage NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.get_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Akses admin diperlukan.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.name,
    COUNT(s.id),
    COUNT(a.id) FILTER (WHERE a.status = 'hadir'),
    COUNT(a.id) FILTER (WHERE a.status = 'terlambat'),
    COUNT(a.id) FILTER (WHERE a.status = 'izin'),
    COUNT(a.id) FILTER (WHERE a.status = 'sakit'),
    COUNT(a.id) FILTER (WHERE a.status = 'alpa'),
    CASE
      WHEN COUNT(s.id) = 0 THEN 0::NUMERIC
      ELSE ROUND(
        100.0 * COUNT(a.id) FILTER (WHERE a.status IN ('hadir', 'terlambat'))
        / COUNT(s.id),
        1
      )
    END
  FROM public.classes c
  JOIN public.academic_years ay ON ay.id = c.academic_year_id AND ay.is_active
  LEFT JOIN public.students s ON s.class_id = c.id AND s.active
  LEFT JOIN public.attendance a
    ON a.student_id = s.id AND a.date = p_date
  GROUP BY c.id, c.name
  ORDER BY c.name;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_attendance_trend(p_end_date DATE)
RETURNS TABLE (attendance_date DATE, attendance_percentage NUMERIC)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.get_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Akses admin diperlukan.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH active_students AS (
    SELECT s.id
    FROM public.students s
    JOIN public.classes c ON c.id = s.class_id
    JOIN public.academic_years ay ON ay.id = c.academic_year_id AND ay.is_active
    WHERE s.active
  ),
  dates AS (
    SELECT generated_date::DATE AS report_date
    FROM generate_series(p_end_date - 29, p_end_date, INTERVAL '1 day')
      AS date_series(generated_date)
  )
  SELECT
    d.report_date,
    CASE
      WHEN EXTRACT(ISODOW FROM d.report_date)::INT = ANY(
        COALESCE(
          (SELECT cfg.school_days FROM public.attendance_settings cfg WHERE cfg.id),
          ARRAY[1, 2, 3, 4, 5]
        )
      ) AND NOT EXISTS (
        SELECT 1 FROM public.holidays h WHERE h.date = d.report_date
      )
      THEN CASE WHEN (SELECT COUNT(*) FROM active_students) = 0 THEN 0::NUMERIC
        ELSE ROUND(
          100.0 * COUNT(a.id) FILTER (
            WHERE a.status IN ('hadir', 'terlambat')
              AND s.id IS NOT NULL
              AND ay.id IS NOT NULL
          ) / (SELECT COUNT(*) FROM active_students),
          1
        )
      END
      ELSE NULL
    END
  FROM dates d
  LEFT JOIN public.attendance a ON a.date = d.report_date
  LEFT JOIN public.students s ON s.id = a.student_id AND s.active
  LEFT JOIN public.classes c ON c.id = s.class_id
  LEFT JOIN public.academic_years ay ON ay.id = c.academic_year_id AND ay.is_active
  GROUP BY d.report_date
  ORDER BY d.report_date;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_late_students(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  student_id UUID,
  student_name TEXT,
  class_name TEXT,
  late_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.get_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Akses admin diperlukan.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT s.id, s.full_name, c.name, COUNT(a.id)
  FROM public.attendance a
  JOIN public.students s ON s.id = a.student_id AND s.active
  JOIN public.classes c ON c.id = s.class_id
  JOIN public.academic_years ay ON ay.id = c.academic_year_id AND ay.is_active
  WHERE a.status = 'terlambat'
    AND a.date BETWEEN p_start_date AND p_end_date
  GROUP BY s.id, s.full_name, c.name
  ORDER BY COUNT(a.id) DESC, s.full_name
  LIMIT 10;
END;
$$;

CREATE OR REPLACE FUNCTION public.report_daily_rows(
  p_date DATE,
  p_class_id UUID,
  p_status public.attendance_status
)
RETURNS TABLE (
  student_id UUID,
  nis TEXT,
  student_name TEXT,
  class_id UUID,
  class_name TEXT,
  homeroom_teacher_name TEXT,
  attendance_status public.attendance_status,
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  note TEXT,
  total_hadir BIGINT,
  total_terlambat BIGINT,
  total_izin BIGINT,
  total_sakit BIGINT,
  total_alpa BIGINT,
  total_belum_scan BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.assert_attendance_report_scope(p_class_id);
  PERFORM public.assert_attendance_report_period(p_date, p_date);

  RETURN QUERY
  SELECT
    s.id,
    s.nis,
    s.full_name,
    c.id,
    c.name,
    COALESCE(p.full_name, ''),
    a.status,
    a.check_in_at,
    a.check_out_at,
    a.note,
    COUNT(a.id) FILTER (WHERE a.status = 'hadir') OVER (),
    COUNT(a.id) FILTER (WHERE a.status = 'terlambat') OVER (),
    COUNT(a.id) FILTER (WHERE a.status = 'izin') OVER (),
    COUNT(a.id) FILTER (WHERE a.status = 'sakit') OVER (),
    COUNT(a.id) FILTER (WHERE a.status = 'alpa') OVER (),
    COUNT(s.id) FILTER (WHERE a.id IS NULL) OVER ()
  FROM public.classes c
  JOIN public.academic_years ay ON ay.id = c.academic_year_id
  JOIN public.students s ON s.class_id = c.id AND s.active
  LEFT JOIN public.profiles p ON p.id = c.homeroom_teacher_id
  LEFT JOIN public.attendance a
    ON a.student_id = s.id
   AND a.date = p_date
   AND (p_status IS NULL OR a.status = p_status)
  WHERE c.id = p_class_id
    AND ay.start_date <= p_date
    AND ay.end_date >= p_date
    AND (p_status IS NULL OR a.id IS NOT NULL)
  ORDER BY s.full_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.report_monthly_students(
  p_year INT,
  p_month INT,
  p_class_id UUID,
  p_status public.attendance_status
)
RETURNS TABLE (
  class_id UUID,
  class_name TEXT,
  homeroom_teacher_name TEXT,
  student_id UUID,
  nis TEXT,
  student_name TEXT,
  attendance_by_day JSONB,
  hadir_count BIGINT,
  terlambat_count BIGINT,
  izin_count BIGINT,
  sakit_count BIGINT,
  alpa_count BIGINT,
  school_day_count BIGINT,
  attendance_percentage NUMERIC,
  total_hadir BIGINT,
  total_terlambat BIGINT,
  total_izin BIGINT,
  total_sakit BIGINT,
  total_alpa BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_start DATE;
  v_end DATE;
BEGIN
  IF p_month < 1 OR p_month > 12 THEN
    RAISE EXCEPTION 'Bulan laporan tidak valid.' USING ERRCODE = '22007';
  END IF;
  v_start := MAKE_DATE(p_year, p_month, 1);
  v_end := (v_start + INTERVAL '1 month - 1 day')::DATE;
  PERFORM public.assert_attendance_report_scope(p_class_id);
  PERFORM public.assert_attendance_report_period(v_start, v_end);

  RETURN QUERY
  WITH settings AS (
    SELECT COALESCE(
      (SELECT cfg.school_days FROM public.attendance_settings cfg WHERE cfg.id),
      ARRAY[1, 2, 3, 4, 5]
    ) AS school_days
  ),
  school_days AS (
    SELECT COUNT(*)::BIGINT AS total
    FROM generate_series(v_start, v_end, INTERVAL '1 day')
      AS date_series(generated_date)
    CROSS JOIN settings cfg
    WHERE EXTRACT(ISODOW FROM generated_date)::INT = ANY(cfg.school_days)
      AND NOT EXISTS (
        SELECT 1 FROM public.holidays h
        WHERE h.date = generated_date::DATE
      )
  ),
  days AS (
    SELECT generated_date::DATE AS day_date
    FROM generate_series(v_start, v_end, INTERVAL '1 day')
      AS date_series(generated_date)
  ),
  student_rows AS (
    SELECT
      c.id AS class_id,
      c.name AS class_name,
      COALESCE(p.full_name, '') AS homeroom_teacher_name,
      s.id AS student_id,
      s.nis,
      s.full_name AS student_name,
      jsonb_object_agg(
        TO_CHAR(d.day_date, 'DD'),
        CASE WHEN p_status IS NOT NULL AND a.status <> p_status THEN NULL
          WHEN a.status = 'hadir' THEN 'H'
          WHEN a.status = 'terlambat' THEN 'T'
          WHEN a.status = 'izin' THEN 'I'
          WHEN a.status = 'sakit' THEN 'S'
          WHEN a.status = 'alpa' THEN 'A'
          ELSE NULL
        END
      ) FILTER (
        WHERE a.id IS NOT NULL
          AND (p_status IS NULL OR a.status = p_status)
      ) AS attendance_by_day,
      COUNT(a.id) FILTER (
        WHERE a.status = 'hadir'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS hadir_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'terlambat'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS terlambat_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'izin'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS izin_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'sakit'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS sakit_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'alpa'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS alpa_count,
      COUNT(a.id) FILTER (
        WHERE a.status IN ('hadir', 'terlambat')
          AND EXTRACT(ISODOW FROM a.date)::INT = ANY(cfg.school_days)
          AND NOT EXISTS (
            SELECT 1 FROM public.holidays h WHERE h.date = a.date
          )
      ) AS present_count,
      sd.total AS school_day_count
    FROM public.classes c
    JOIN public.academic_years ay ON ay.id = c.academic_year_id
    JOIN public.students s ON s.class_id = c.id AND s.active
    LEFT JOIN public.profiles p ON p.id = c.homeroom_teacher_id
    CROSS JOIN days d
    CROSS JOIN school_days sd
    CROSS JOIN settings cfg
    LEFT JOIN public.attendance a
      ON a.student_id = s.id
     AND a.date = d.day_date
    WHERE c.id = p_class_id
      AND ay.start_date <= v_start
      AND ay.end_date >= v_end
    GROUP BY c.id, c.name, p.full_name, s.id, s.nis, s.full_name, sd.total
  )
  SELECT
    r.class_id,
    r.class_name,
    r.homeroom_teacher_name,
    r.student_id,
    r.nis,
    r.student_name,
    COALESCE(r.attendance_by_day, '{}'::JSONB),
    r.hadir_count,
    r.terlambat_count,
    r.izin_count,
    r.sakit_count,
    r.alpa_count,
    r.school_day_count,
    CASE WHEN r.school_day_count = 0 THEN 0::NUMERIC
      ELSE ROUND(100.0 * r.present_count / r.school_day_count, 1)
    END,
    (SUM(r.hadir_count) OVER ())::BIGINT,
    (SUM(r.terlambat_count) OVER ())::BIGINT,
    (SUM(r.izin_count) OVER ())::BIGINT,
    (SUM(r.sakit_count) OVER ())::BIGINT,
    (SUM(r.alpa_count) OVER ())::BIGINT
  FROM student_rows r
  ORDER BY r.student_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.report_class_summary(
  p_start_date DATE,
  p_end_date DATE,
  p_class_id UUID,
  p_status public.attendance_status
)
RETURNS TABLE (
  class_id UUID,
  class_name TEXT,
  homeroom_teacher_name TEXT,
  total_students BIGINT,
  hadir_count BIGINT,
  terlambat_count BIGINT,
  izin_count BIGINT,
  sakit_count BIGINT,
  alpa_count BIGINT,
  school_day_count BIGINT,
  attendance_percentage NUMERIC,
  total_hadir BIGINT,
  total_terlambat BIGINT,
  total_izin BIGINT,
  total_sakit BIGINT,
  total_alpa BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.assert_attendance_report_scope(p_class_id);
  PERFORM public.assert_attendance_report_period(p_start_date, p_end_date);

  RETURN QUERY
  WITH settings AS (
    SELECT COALESCE(
      (SELECT cfg.school_days FROM public.attendance_settings cfg WHERE cfg.id),
      ARRAY[1, 2, 3, 4, 5]
    ) AS school_days
  ),
  school_days AS (
    SELECT COUNT(*)::BIGINT AS total
    FROM generate_series(p_start_date, p_end_date, INTERVAL '1 day')
      AS date_series(generated_date)
    CROSS JOIN settings cfg
    WHERE EXTRACT(ISODOW FROM generated_date)::INT = ANY(cfg.school_days)
      AND NOT EXISTS (
        SELECT 1 FROM public.holidays h
        WHERE h.date = generated_date::DATE
      )
  ),
  class_rows AS (
    SELECT
      c.id AS class_id,
      c.name AS class_name,
      COALESCE(p.full_name, '') AS homeroom_teacher_name,
      COUNT(DISTINCT s.id) AS total_students,
      COUNT(a.id) FILTER (
        WHERE a.status = 'hadir'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS hadir_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'terlambat'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS terlambat_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'izin'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS izin_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'sakit'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS sakit_count,
      COUNT(a.id) FILTER (
        WHERE a.status = 'alpa'
          AND (p_status IS NULL OR a.status = p_status)
      ) AS alpa_count,
      COUNT(a.id) FILTER (
        WHERE a.status IN ('hadir', 'terlambat')
          AND EXTRACT(ISODOW FROM a.date)::INT = ANY(cfg.school_days)
          AND NOT EXISTS (
            SELECT 1 FROM public.holidays h WHERE h.date = a.date
          )
      ) AS present_count,
      sd.total AS school_day_count
    FROM public.classes c
    JOIN public.academic_years ay ON ay.id = c.academic_year_id
    LEFT JOIN public.students s ON s.class_id = c.id AND s.active
    LEFT JOIN public.profiles p ON p.id = c.homeroom_teacher_id
    LEFT JOIN public.attendance a
      ON a.student_id = s.id
     AND a.date BETWEEN p_start_date AND p_end_date
    CROSS JOIN school_days sd
    CROSS JOIN settings cfg
    WHERE ay.start_date <= p_start_date
      AND ay.end_date >= p_end_date
      AND (p_class_id IS NULL OR c.id = p_class_id)
    GROUP BY c.id, c.name, p.full_name, sd.total
  )
  SELECT
    r.class_id,
    r.class_name,
    r.homeroom_teacher_name,
    r.total_students,
    r.hadir_count,
    r.terlambat_count,
    r.izin_count,
    r.sakit_count,
    r.alpa_count,
    r.school_day_count,
    CASE
      WHEN r.total_students = 0 OR r.school_day_count = 0 THEN 0::NUMERIC
      ELSE ROUND(
        100.0 * r.present_count
          / (r.total_students * r.school_day_count),
        1
      )
    END,
    (SUM(r.hadir_count) OVER ())::BIGINT,
    (SUM(r.terlambat_count) OVER ())::BIGINT,
    (SUM(r.izin_count) OVER ())::BIGINT,
    (SUM(r.sakit_count) OVER ())::BIGINT,
    (SUM(r.alpa_count) OVER ())::BIGINT
  FROM class_rows r
  ORDER BY r.class_name;
END;
$$;

REVOKE ALL ON FUNCTION public.assert_attendance_report_scope(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assert_attendance_report_period(DATE, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_admin_attendance_summary(DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_admin_class_attendance(DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_admin_attendance_trend(DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_admin_late_students(DATE, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_daily_rows(DATE, UUID, public.attendance_status) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_monthly_students(INT, INT, UUID, public.attendance_status) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_class_summary(DATE, DATE, UUID, public.attendance_status) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.assert_attendance_report_scope(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assert_attendance_report_period(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_attendance_summary(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_class_attendance(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_attendance_trend(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_late_students(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_daily_rows(DATE, UUID, public.attendance_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_monthly_students(INT, INT, UUID, public.attendance_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_class_summary(DATE, DATE, UUID, public.attendance_status) TO authenticated;
