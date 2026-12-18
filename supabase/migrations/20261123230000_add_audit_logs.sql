CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id UUID,
  actor_role public.app_role,
  action TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  table_name TEXT NOT NULL CHECK (
    table_name IN (
      'students',
      'attendance',
      'attendance_settings',
      'classes',
      'profiles',
      'parent_access_tokens'
    )
  ),
  record_id TEXT NOT NULL,
  old_data JSONB,
  new_data JSONB,
  request_source TEXT NOT NULL
);

CREATE INDEX idx_audit_logs_occurred_at
  ON public.audit_logs(occurred_at DESC);
CREATE INDEX idx_audit_logs_actor_occurred_at
  ON public.audit_logs(actor_id, occurred_at DESC);
CREATE INDEX idx_audit_logs_table_action_occurred_at
  ON public.audit_logs(table_name, action, occurred_at DESC);
CREATE INDEX idx_audit_logs_record
  ON public.audit_logs(table_name, record_id, occurred_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;

CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.get_user_role() = 'admin');

CREATE OR REPLACE FUNCTION public.mask_audit_data(p_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_data JSONB := p_data;
  v_phone TEXT;
BEGIN
  IF v_data IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_data ? 'parent_phone' THEN
    v_phone := v_data->>'parent_phone';
    v_data := jsonb_set(
      v_data,
      '{parent_phone}',
      CASE
        WHEN v_phone IS NULL THEN 'null'::JSONB
        ELSE to_jsonb(right(v_phone, 4))
      END,
      TRUE
    );
  END IF;

  RETURN v_data - 'token_hash';
END;
$$;

CREATE OR REPLACE FUNCTION public.capture_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_old_raw JSONB;
  v_new_raw JSONB;
  v_old_data JSONB;
  v_new_data JSONB;
  v_record JSONB;
  v_actor_id UUID := auth.uid();
  v_actor_role public.app_role;
  v_action TEXT := lower(TG_OP);
  v_request_source TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new_raw := to_jsonb(NEW);
    v_record := v_new_raw;
  ELSIF TG_OP = 'UPDATE' THEN
    v_old_raw := to_jsonb(OLD);
    v_new_raw := to_jsonb(NEW);
    IF v_old_raw IS NOT DISTINCT FROM v_new_raw THEN
      RETURN NEW;
    END IF;
    v_record := v_new_raw;
  ELSE
    v_old_raw := to_jsonb(OLD);
    v_record := v_old_raw;
  END IF;

  SELECT p.role INTO v_actor_role
  FROM public.profiles AS p
  WHERE p.id = v_actor_id;

  v_old_data := public.mask_audit_data(v_old_raw);
  v_new_data := public.mask_audit_data(v_new_raw);
  v_request_source := COALESCE(
    NULLIF(current_setting('app.request_source', TRUE), ''),
    NULLIF(current_setting('request.jwt.claim.role', TRUE), ''),
    NULLIF(current_setting('application_name', TRUE), ''),
    'database'
  );

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    table_name,
    record_id,
    old_data,
    new_data,
    request_source
  )
  VALUES (
    v_actor_id,
    v_actor_role,
    v_action,
    TG_TABLE_NAME,
    v_record->>'id',
    v_old_data,
    v_new_data,
    left(v_request_source, 200)
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs bersifat immutable.'
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.mask_audit_data(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_audit_log() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_audit_log_mutation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER audit_logs_reject_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_log_mutation();

CREATE TRIGGER audit_students
  AFTER INSERT OR UPDATE OR DELETE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log();
CREATE TRIGGER audit_attendance
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log();
CREATE TRIGGER audit_attendance_settings
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance_settings
  FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log();
CREATE TRIGGER audit_classes
  AFTER INSERT OR UPDATE OR DELETE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log();
CREATE TRIGGER audit_profiles
  AFTER INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log();
CREATE TRIGGER audit_parent_access_tokens
  AFTER INSERT OR UPDATE OR DELETE ON public.parent_access_tokens
  FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log();

CREATE OR REPLACE FUNCTION public.get_attendance_audit_history(
  p_attendance_ids UUID[]
)
RETURNS TABLE (
  attendance_id UUID,
  actor_id UUID,
  actor_name TEXT,
  actor_role public.app_role,
  action TEXT,
  old_status public.attendance_status,
  new_status public.attendance_status,
  occurred_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role public.app_role := public.get_user_role();
BEGIN
  IF auth.uid() IS NULL OR v_role IS NULL OR v_role NOT IN ('admin', 'wali_kelas') THEN
    RAISE EXCEPTION 'Akses riwayat absensi ditolak.'
      USING ERRCODE = '42501';
  END IF;
  IF COALESCE(cardinality(p_attendance_ids), 0) > 500 THEN
    RAISE EXCEPTION 'Maksimal 500 catatan absensi per permintaan.'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    a.id,
    l.actor_id,
    COALESCE(p.full_name, 'Sistem'),
    l.actor_role,
    l.action,
    NULLIF(l.old_data->>'status', '')::public.attendance_status,
    NULLIF(l.new_data->>'status', '')::public.attendance_status,
    l.occurred_at
  FROM public.audit_logs AS l
  JOIN public.attendance AS a
    ON a.id::TEXT = l.record_id
  JOIN public.students AS s
    ON s.id = a.student_id
  LEFT JOIN public.profiles AS p
    ON p.id = l.actor_id
  WHERE l.table_name = 'attendance'
    AND l.record_id = ANY (
      SELECT requested.id::TEXT
      FROM unnest(COALESCE(p_attendance_ids, ARRAY[]::UUID[]))
        AS requested(id)
    )
    AND (
      v_role = 'admin'
      OR public.is_homeroom_of(s.class_id)
    )
  ORDER BY l.occurred_at DESC, l.id DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_attendance_audit_history(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_audit_history(UUID[]) TO authenticated;
