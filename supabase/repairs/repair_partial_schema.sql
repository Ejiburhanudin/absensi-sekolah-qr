-- Repair a partially initialized Supabase project that already has the
-- standard public.profiles table and public.app_role enum.
--
-- This script does not drop or rewrite existing profile rows. It creates
-- missing base tables, functions, indexes, triggers, and RLS policies.
-- Review before running it in SQL Editor. Do not use it on a database whose
-- existing tables have a different schema.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $types$
BEGIN
  IF to_regtype('public.app_role') IS NULL THEN
    EXECUTE 'CREATE TYPE public.app_role AS ENUM (''admin'', ''guru'', ''wali_kelas'')';
  END IF;
  IF to_regtype('public.attendance_status') IS NULL THEN
    EXECUTE 'CREATE TYPE public.attendance_status AS ENUM (''hadir'', ''terlambat'', ''izin'', ''sakit'', ''alpa'')';
  END IF;
  IF to_regtype('public.attendance_source') IS NULL THEN
    EXECUTE 'CREATE TYPE public.attendance_source AS ENUM (''qr'', ''manual'')';
  END IF;
  IF to_regtype('public.scan_result') IS NULL THEN
    EXECUTE 'CREATE TYPE public.scan_result AS ENUM (''ok'', ''duplicate'', ''invalid_signature'', ''unknown_student'', ''outside_hours'')';
  END IF;
  IF to_regtype('public.notification_type') IS NULL THEN
    EXECUTE 'CREATE TYPE public.notification_type AS ENUM (''check_in'', ''check_out'', ''absent'')';
  END IF;
  IF to_regtype('public.notification_status') IS NULL THEN
    EXECUTE 'CREATE TYPE public.notification_status AS ENUM (''pending'', ''sent'', ''failed'')';
  END IF;
END;
$types$;

DO $preflight$
DECLARE
  v_role_type TEXT;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'Repair dibatalkan: public.profiles tidak ditemukan. Pastikan proyek Supabase yang dipilih benar.';
  END IF;

  SELECT udt_name
  INTO v_role_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'profiles'
    AND column_name = 'role';

  IF v_role_type IS DISTINCT FROM 'app_role' THEN
    RAISE EXCEPTION 'Repair dibatalkan: public.profiles.role tidak memakai public.app_role.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('id'), ('full_name'), ('phone'), ('active'), ('created_at'), ('updated_at')
    ) AS required(column_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.columns c
      WHERE c.table_schema = 'public'
        AND c.table_name = 'profiles'
        AND c.column_name = required.column_name
    )
  ) THEN
    RAISE EXCEPTION 'Repair dibatalkan: struktur public.profiles tidak cocok dengan skema aplikasi.';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM pg_enum
    WHERE enumtypid = 'public.app_role'::regtype
  ) <> 3
  OR NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'public.app_role'::regtype AND enumlabel = 'admin'
  )
  OR NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'public.app_role'::regtype AND enumlabel = 'guru'
  )
  OR NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'public.app_role'::regtype AND enumlabel = 'wali_kelas'
  ) THEN
    RAISE EXCEPTION 'Repair dibatalkan: public.app_role memiliki nilai yang tidak sesuai.';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.academic_years (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_date_range CHECK (end_date > start_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_academic_years_single_active
  ON public.academic_years (is_active) WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS public.classes (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 TEXT NOT NULL,
  grade                INT NOT NULL,
  academic_year_id     UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
  homeroom_teacher_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.students (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nis          TEXT NOT NULL UNIQUE,
  nisn         TEXT,
  full_name    TEXT NOT NULL,
  gender       TEXT NOT NULL CHECK (gender IN ('L', 'P')),
  class_id     UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  parent_name  TEXT,
  parent_phone TEXT CHECK (parent_phone IS NULL OR parent_phone ~ '^62\d{9,13}$'),
  wa_opt_in    BOOLEAN NOT NULL DEFAULT TRUE,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);

CREATE TABLE IF NOT EXISTS public.attendance_settings (
  id                  BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  clock_in_start      TIME NOT NULL DEFAULT '06:30',
  late_after          TIME NOT NULL DEFAULT '07:00',
  clock_in_end        TIME NOT NULL DEFAULT '09:00',
  clock_out_start     TIME NOT NULL DEFAULT '14:00',
  school_days         INT[] NOT NULL DEFAULT '{1,2,3,4,5}',
  notify_on_check_in  BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_check_out BOOLEAN NOT NULL DEFAULT FALSE,
  notify_on_absent    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attendance (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  date         DATE NOT NULL,
  check_in_at  TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  status       public.attendance_status NOT NULL,
  source       public.attendance_source NOT NULL DEFAULT 'qr',
  recorded_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT unique_student_date UNIQUE (student_id, date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(date);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance(student_id, date);

CREATE TABLE IF NOT EXISTS public.scan_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        UUID REFERENCES public.students(id) ON DELETE SET NULL,
  raw_payload_hash  TEXT NOT NULL,
  result            public.scan_result NOT NULL,
  scanned_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  device_label      TEXT
);

CREATE TABLE IF NOT EXISTS public.notification_queue (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  type        public.notification_type NOT NULL,
  message     TEXT NOT NULL,
  status      public.notification_status NOT NULL DEFAULT 'pending',
  attempts    INT NOT NULL DEFAULT 0,
  last_error  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.holidays (
  date        DATE PRIMARY KEY,
  name        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.is_homeroom_of(p_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes
    WHERE id = p_class_id AND homeroom_teacher_id = auth.uid()
  )
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;

DO $triggers$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass AND tgname = 'set_profiles_updated_at' AND NOT tgisinternal) THEN
    EXECUTE 'CREATE TRIGGER set_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.academic_years'::regclass AND tgname = 'set_academic_years_updated_at' AND NOT tgisinternal) THEN
    EXECUTE 'CREATE TRIGGER set_academic_years_updated_at BEFORE UPDATE ON public.academic_years FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.classes'::regclass AND tgname = 'set_classes_updated_at' AND NOT tgisinternal) THEN
    EXECUTE 'CREATE TRIGGER set_classes_updated_at BEFORE UPDATE ON public.classes FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.students'::regclass AND tgname = 'set_students_updated_at' AND NOT tgisinternal) THEN
    EXECUTE 'CREATE TRIGGER set_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.attendance_settings'::regclass AND tgname = 'set_attendance_settings_updated_at' AND NOT tgisinternal) THEN
    EXECUTE 'CREATE TRIGGER set_attendance_settings_updated_at BEFORE UPDATE ON public.attendance_settings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.attendance'::regclass AND tgname = 'set_attendance_updated_at' AND NOT tgisinternal) THEN
    EXECUTE 'CREATE TRIGGER set_attendance_updated_at BEFORE UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()';
  END IF;
END;
$triggers$;

DO $policies$
DECLARE
  p RECORD;
BEGIN
  FOR p IN
    SELECT *
    FROM (VALUES
      ('profiles', 'profiles_select_own', $ddl$CREATE POLICY profiles_select_own ON public.profiles FOR SELECT USING (id = auth.uid())$ddl$),
      ('profiles', 'profiles_select_admin', $ddl$CREATE POLICY profiles_select_admin ON public.profiles FOR SELECT USING (public.get_user_role() = 'admin')$ddl$),
      ('profiles', 'profiles_insert_admin', $ddl$CREATE POLICY profiles_insert_admin ON public.profiles FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('profiles', 'profiles_update_own', $ddl$CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid())$ddl$),
      ('profiles', 'profiles_update_admin', $ddl$CREATE POLICY profiles_update_admin ON public.profiles FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),
      ('profiles', 'profiles_delete_admin', $ddl$CREATE POLICY profiles_delete_admin ON public.profiles FOR DELETE USING (public.get_user_role() = 'admin')$ddl$),

      ('academic_years', 'academic_years_select', $ddl$CREATE POLICY academic_years_select ON public.academic_years FOR SELECT USING (auth.uid() IS NOT NULL)$ddl$),
      ('academic_years', 'academic_years_insert_admin', $ddl$CREATE POLICY academic_years_insert_admin ON public.academic_years FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('academic_years', 'academic_years_update_admin', $ddl$CREATE POLICY academic_years_update_admin ON public.academic_years FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),
      ('academic_years', 'academic_years_delete_admin', $ddl$CREATE POLICY academic_years_delete_admin ON public.academic_years FOR DELETE USING (public.get_user_role() = 'admin')$ddl$),

      ('classes', 'classes_select', $ddl$CREATE POLICY classes_select ON public.classes FOR SELECT USING (auth.uid() IS NOT NULL)$ddl$),
      ('classes', 'classes_insert_admin', $ddl$CREATE POLICY classes_insert_admin ON public.classes FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('classes', 'classes_update_admin', $ddl$CREATE POLICY classes_update_admin ON public.classes FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),
      ('classes', 'classes_delete_admin', $ddl$CREATE POLICY classes_delete_admin ON public.classes FOR DELETE USING (public.get_user_role() = 'admin')$ddl$),

      ('students', 'students_select_admin', $ddl$CREATE POLICY students_select_admin ON public.students FOR SELECT USING (public.get_user_role() = 'admin')$ddl$),
      ('students', 'students_insert_admin', $ddl$CREATE POLICY students_insert_admin ON public.students FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('students', 'students_update_admin', $ddl$CREATE POLICY students_update_admin ON public.students FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),
      ('students', 'students_delete_admin', $ddl$CREATE POLICY students_delete_admin ON public.students FOR DELETE USING (public.get_user_role() = 'admin')$ddl$),
      ('students', 'students_select_guru', $ddl$CREATE POLICY students_select_guru ON public.students FOR SELECT USING (public.get_user_role() = 'guru')$ddl$),
      ('students', 'students_select_wali', $ddl$CREATE POLICY students_select_wali ON public.students FOR SELECT USING (public.get_user_role() = 'wali_kelas' AND public.is_homeroom_of(class_id))$ddl$),
      ('students', 'students_update_wali', $ddl$CREATE POLICY students_update_wali ON public.students FOR UPDATE USING (public.get_user_role() = 'wali_kelas' AND public.is_homeroom_of(class_id))$ddl$),

      ('attendance_settings', 'attendance_settings_select', $ddl$CREATE POLICY attendance_settings_select ON public.attendance_settings FOR SELECT USING (auth.uid() IS NOT NULL)$ddl$),
      ('attendance_settings', 'attendance_settings_insert_admin', $ddl$CREATE POLICY attendance_settings_insert_admin ON public.attendance_settings FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('attendance_settings', 'attendance_settings_update_admin', $ddl$CREATE POLICY attendance_settings_update_admin ON public.attendance_settings FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),

      ('attendance', 'attendance_select_admin', $ddl$CREATE POLICY attendance_select_admin ON public.attendance FOR SELECT USING (public.get_user_role() = 'admin')$ddl$),
      ('attendance', 'attendance_insert_admin', $ddl$CREATE POLICY attendance_insert_admin ON public.attendance FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('attendance', 'attendance_update_admin', $ddl$CREATE POLICY attendance_update_admin ON public.attendance FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),
      ('attendance', 'attendance_delete_admin', $ddl$CREATE POLICY attendance_delete_admin ON public.attendance FOR DELETE USING (public.get_user_role() = 'admin')$ddl$),
      ('attendance', 'attendance_select_guru', $ddl$CREATE POLICY attendance_select_guru ON public.attendance FOR SELECT USING (public.get_user_role() = 'guru')$ddl$),
      ('attendance', 'attendance_select_wali', $ddl$CREATE POLICY attendance_select_wali ON public.attendance FOR SELECT USING (public.get_user_role() = 'wali_kelas' AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)))$ddl$),
      ('attendance', 'attendance_insert_wali', $ddl$CREATE POLICY attendance_insert_wali ON public.attendance FOR INSERT WITH CHECK (public.get_user_role() = 'wali_kelas' AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)))$ddl$),
      ('attendance', 'attendance_update_wali', $ddl$CREATE POLICY attendance_update_wali ON public.attendance FOR UPDATE USING (public.get_user_role() = 'wali_kelas' AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)))$ddl$),

      ('scan_logs', 'scan_logs_select_admin', $ddl$CREATE POLICY scan_logs_select_admin ON public.scan_logs FOR SELECT USING (public.get_user_role() = 'admin')$ddl$),
      ('scan_logs', 'scan_logs_select_wali', $ddl$CREATE POLICY scan_logs_select_wali ON public.scan_logs FOR SELECT USING (public.get_user_role() = 'wali_kelas' AND student_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)))$ddl$),

      ('notification_queue', 'notification_queue_select_admin', $ddl$CREATE POLICY notification_queue_select_admin ON public.notification_queue FOR SELECT USING (public.get_user_role() = 'admin')$ddl$),

      ('holidays', 'holidays_select', $ddl$CREATE POLICY holidays_select ON public.holidays FOR SELECT USING (auth.uid() IS NOT NULL)$ddl$),
      ('holidays', 'holidays_insert_admin', $ddl$CREATE POLICY holidays_insert_admin ON public.holidays FOR INSERT WITH CHECK (public.get_user_role() = 'admin')$ddl$),
      ('holidays', 'holidays_update_admin', $ddl$CREATE POLICY holidays_update_admin ON public.holidays FOR UPDATE USING (public.get_user_role() = 'admin')$ddl$),
      ('holidays', 'holidays_delete_admin', $ddl$CREATE POLICY holidays_delete_admin ON public.holidays FOR DELETE USING (public.get_user_role() = 'admin')$ddl$)
    ) AS policy_def(table_name, policy_name, ddl)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = p.table_name
        AND policyname = p.policy_name
    ) THEN
      EXECUTE p.ddl;
    END IF;
  END LOOP;
END;
$policies$;

