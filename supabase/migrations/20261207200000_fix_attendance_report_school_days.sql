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
