CREATE TABLE public.school_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  body TEXT NOT NULL
    CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
  kind TEXT NOT NULL CHECK (kind IN ('announcement', 'task')),
  target_class_id UUID REFERENCES public.classes(id) ON DELETE CASCADE,
  due_date DATE,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT school_announcement_due_date_kind CHECK (
    kind = 'task' OR due_date IS NULL
  )
);

CREATE INDEX idx_school_announcements_target_published_created
  ON public.school_announcements(target_class_id, published, created_at DESC);

CREATE TRIGGER set_school_announcements_updated_at
  BEFORE UPDATE ON public.school_announcements
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.school_announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_announcements
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_announcements
  TO authenticated;
GRANT ALL ON public.school_announcements TO service_role;

CREATE POLICY school_announcements_select
  ON public.school_announcements
  FOR SELECT TO authenticated
  USING (
    public.get_user_role()::TEXT = 'admin'
    OR (
      public.get_user_role()::TEXT = 'siswa'
      AND published
      AND (
        target_class_id IS NULL
        OR public.is_active_student_class_owner(target_class_id)
      )
    )
  );

CREATE POLICY school_announcements_insert_admin
  ON public.school_announcements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_user_role()::TEXT = 'admin'
    AND created_by = auth.uid()
  );

CREATE POLICY school_announcements_update_admin
  ON public.school_announcements
  FOR UPDATE TO authenticated
  USING (public.get_user_role()::TEXT = 'admin')
  WITH CHECK (public.get_user_role()::TEXT = 'admin');

CREATE POLICY school_announcements_delete_admin
  ON public.school_announcements
  FOR DELETE TO authenticated
  USING (public.get_user_role()::TEXT = 'admin');

CREATE TABLE public.student_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL
    REFERENCES public.students(id) ON DELETE CASCADE,
  correction_request_id UUID NOT NULL UNIQUE
    REFERENCES public.attendance_correction_requests(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_student_notifications_unread
  ON public.student_notifications(student_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.student_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_notifications
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.student_notifications TO authenticated;
GRANT ALL ON public.student_notifications TO service_role;

CREATE POLICY student_notifications_select_own
  ON public.student_notifications
  FOR SELECT TO authenticated
  USING (public.is_active_student_owner(student_id));

CREATE OR REPLACE FUNCTION public.create_student_correction_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_student_id UUID;
  v_status_label TEXT;
  v_title TEXT;
  v_body TEXT;
BEGIN
  IF OLD.status <> 'pending'
    OR NEW.status NOT IN ('approved', 'rejected') THEN
    RETURN NEW;
  END IF;

  SELECT a.student_id
  INTO v_student_id
  FROM public.attendance AS a
  WHERE a.id = NEW.attendance_id;

  IF v_student_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_status_label := CASE
    WHEN NEW.status = 'approved' THEN 'disetujui'
    ELSE 'ditolak'
  END;
  v_title := CASE
    WHEN NEW.status = 'approved' THEN 'Koreksi absensi disetujui'
    ELSE 'Koreksi absensi ditolak'
  END;
  v_body :=
    'Permintaan koreksi absensi tanggal '
    || to_char(NEW.attendance_date, 'DD-MM-YYYY')
    || ' ' || v_status_label || '.';

  IF NULLIF(btrim(NEW.admin_response), '') IS NOT NULL THEN
    v_body := v_body || ' Catatan admin: ' || btrim(NEW.admin_response);
  END IF;

  INSERT INTO public.student_notifications (
    student_id,
    correction_request_id,
    attendance_date,
    title,
    body,
    created_at
  )
  VALUES (
    v_student_id,
    NEW.id,
    NEW.attendance_date,
    v_title,
    v_body,
    COALESCE(NEW.reviewed_at, now())
  )
  ON CONFLICT (correction_request_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.create_student_correction_notification()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER attendance_correction_notification
  AFTER UPDATE OF status ON public.attendance_correction_requests
  FOR EACH ROW
  WHEN (OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected'))
  EXECUTE FUNCTION public.create_student_correction_notification();

INSERT INTO public.student_notifications (
  student_id,
  correction_request_id,
  attendance_date,
  title,
  body,
  created_at
)
SELECT
  a.student_id,
  r.id,
  r.attendance_date,
  CASE
    WHEN r.status = 'approved' THEN 'Koreksi absensi disetujui'
    ELSE 'Koreksi absensi ditolak'
  END,
  'Permintaan koreksi absensi tanggal '
    || to_char(r.attendance_date, 'DD-MM-YYYY')
    || CASE
      WHEN r.status = 'approved' THEN ' disetujui.'
      ELSE ' ditolak.'
    END
    || CASE
      WHEN NULLIF(btrim(r.admin_response), '') IS NOT NULL
        THEN ' Catatan admin: ' || btrim(r.admin_response)
      ELSE ''
    END,
  COALESCE(r.reviewed_at, r.created_at)
FROM public.attendance_correction_requests AS r
JOIN public.attendance AS a ON a.id = r.attendance_id
WHERE r.status IN ('approved', 'rejected')
ON CONFLICT (correction_request_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.mark_student_notification_read(
  p_notification_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.get_user_role()::TEXT <> 'siswa' THEN
    RAISE EXCEPTION 'Akses akun siswa diperlukan.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.student_notifications AS n
  SET read_at = COALESCE(n.read_at, now())
  WHERE n.id = p_notification_id
    AND public.is_active_student_owner(n.student_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notifikasi tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_student_guardian_contact()
RETURNS TABLE (
  parent_name TEXT,
  parent_phone TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.get_user_role()::TEXT <> 'siswa' THEN
    RAISE EXCEPTION 'Akses akun siswa diperlukan.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT s.parent_name, s.parent_phone
  FROM public.students AS s
  WHERE s.auth_user_id = auth.uid()
    AND s.active;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_student_guardian_contact(
  p_parent_name TEXT,
  p_parent_phone TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_parent_name TEXT := NULLIF(btrim(p_parent_name), '');
  v_parent_phone TEXT := regexp_replace(COALESCE(p_parent_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF auth.uid() IS NULL OR public.get_user_role()::TEXT <> 'siswa' THEN
    RAISE EXCEPTION 'Akses akun siswa diperlukan.'
      USING ERRCODE = '42501';
  END IF;

  IF v_parent_name IS NOT NULL AND char_length(v_parent_name) > 100 THEN
    RAISE EXCEPTION 'Nama orang tua/wali maksimal 100 karakter.'
      USING ERRCODE = '22023';
  END IF;

  IF left(v_parent_phone, 2) = '00' THEN
    v_parent_phone := substr(v_parent_phone, 3);
  END IF;
  IF left(v_parent_phone, 1) = '0' THEN
    v_parent_phone := '62' || substr(v_parent_phone, 2);
  ELSIF left(v_parent_phone, 1) = '8' THEN
    v_parent_phone := '62' || v_parent_phone;
  END IF;

  IF v_parent_phone !~ '^62[0-9]{9,13}$' THEN
    RAISE EXCEPTION 'Nomor WhatsApp harus valid dengan format Indonesia.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.students
  SET
    parent_name = v_parent_name,
    parent_phone = v_parent_phone
  WHERE auth_user_id = auth.uid()
    AND active;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data siswa aktif tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_student_notification_read(UUID)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_student_guardian_contact()
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_student_guardian_contact(TEXT, TEXT)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.mark_student_notification_read(UUID)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_guardian_contact()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_student_guardian_contact(TEXT, TEXT)
  TO authenticated;
