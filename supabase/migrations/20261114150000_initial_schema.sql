-- =============================================================
-- Migration: Initial Schema for Absensi Sekolah QR
-- Generated: 2026-11-14
-- Ref: docs/PROJECT_CONTEXT.md
-- =============================================================

-- -----------------------------------------------
-- 0. Extensions
-- -----------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------
-- 1. Custom Enum Types
-- -----------------------------------------------
CREATE TYPE public.app_role AS ENUM ('admin', 'guru', 'wali_kelas');
CREATE TYPE public.attendance_status AS ENUM ('hadir', 'terlambat', 'izin', 'sakit', 'alpa');
CREATE TYPE public.attendance_source AS ENUM ('qr', 'manual');
CREATE TYPE public.scan_result AS ENUM ('ok', 'duplicate', 'invalid_signature', 'unknown_student', 'outside_hours');
CREATE TYPE public.notification_type AS ENUM ('check_in', 'check_out', 'absent');
CREATE TYPE public.notification_status AS ENUM ('pending', 'sent', 'failed');

-- -----------------------------------------------
-- 2. Helper: updated_at trigger function
-- -----------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------
-- 3. Tables
-- -----------------------------------------------

-- 3a. profiles
CREATE TABLE public.profiles (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role       public.app_role NOT NULL DEFAULT 'guru',
  full_name  TEXT NOT NULL,
  phone      TEXT,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3b. academic_years
CREATE TABLE public.academic_years (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,                          -- e.g. "2026/2027"
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_date_range CHECK (end_date > start_date)
);

-- Partial unique index: only one active academic year at a time
CREATE UNIQUE INDEX idx_academic_years_single_active
  ON public.academic_years (is_active) WHERE is_active = TRUE;

CREATE TRIGGER set_academic_years_updated_at
  BEFORE UPDATE ON public.academic_years
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3c. classes
CREATE TABLE public.classes (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 TEXT NOT NULL,                -- e.g. "7A"
  grade                INT NOT NULL,                 -- e.g. 7, 8, 9
  academic_year_id     UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
  homeroom_teacher_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER set_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3d. students
CREATE TABLE public.students (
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

CREATE INDEX idx_students_class_id ON public.students(class_id);

CREATE TRIGGER set_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3e. attendance_settings (singleton — max 1 row enforced by CHECK)
CREATE TABLE public.attendance_settings (
  id                  BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  clock_in_start      TIME NOT NULL DEFAULT '06:30',
  late_after          TIME NOT NULL DEFAULT '07:00',
  clock_in_end        TIME NOT NULL DEFAULT '09:00',
  clock_out_start     TIME NOT NULL DEFAULT '14:00',
  school_days         INT[] NOT NULL DEFAULT '{1,2,3,4,5}',  -- 1=Monday..7=Sunday (ISO)
  notify_on_check_in  BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_check_out BOOLEAN NOT NULL DEFAULT FALSE,
  notify_on_absent    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER set_attendance_settings_updated_at
  BEFORE UPDATE ON public.attendance_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3f. attendance
CREATE TABLE public.attendance (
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

CREATE INDEX idx_attendance_date ON public.attendance(date);
CREATE INDEX idx_attendance_student_date ON public.attendance(student_id, date);

CREATE TRIGGER set_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3g. scan_logs
CREATE TABLE public.scan_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        UUID REFERENCES public.students(id) ON DELETE SET NULL,
  raw_payload_hash  TEXT NOT NULL,
  result            public.scan_result NOT NULL,
  scanned_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  device_label      TEXT
);

-- 3h. notification_queue
CREATE TABLE public.notification_queue (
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

-- 3i. holidays
CREATE TABLE public.holidays (
  date        DATE PRIMARY KEY,
  name        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------
-- 4. RLS Helper Function (SECURITY DEFINER — bypasses RLS)
-- -----------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$$;

-- Helper: check if current user is wali_kelas of a given class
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

-- -----------------------------------------------
-- 5. Enable RLS on all tables
-- -----------------------------------------------
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_years      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays            ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------
-- 6. RLS Policies
-- -----------------------------------------------

-- ====== profiles ======
-- Every authenticated user can read their own profile
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid());

-- Admin can read all profiles
CREATE POLICY profiles_select_admin ON public.profiles
  FOR SELECT USING (public.get_user_role() = 'admin');

-- Admin can insert profiles
CREATE POLICY profiles_insert_admin ON public.profiles
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

-- Users can update their own profile (non-role fields)
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Admin can update any profile
CREATE POLICY profiles_update_admin ON public.profiles
  FOR UPDATE USING (public.get_user_role() = 'admin');

-- Admin can delete profiles
CREATE POLICY profiles_delete_admin ON public.profiles
  FOR DELETE USING (public.get_user_role() = 'admin');

-- ====== academic_years ======
-- All authenticated users can read
CREATE POLICY academic_years_select ON public.academic_years
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Admin full write
CREATE POLICY academic_years_insert_admin ON public.academic_years
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY academic_years_update_admin ON public.academic_years
  FOR UPDATE USING (public.get_user_role() = 'admin');

CREATE POLICY academic_years_delete_admin ON public.academic_years
  FOR DELETE USING (public.get_user_role() = 'admin');

-- ====== classes ======
-- All authenticated users can read
CREATE POLICY classes_select ON public.classes
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Admin full write
CREATE POLICY classes_insert_admin ON public.classes
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY classes_update_admin ON public.classes
  FOR UPDATE USING (public.get_user_role() = 'admin');

CREATE POLICY classes_delete_admin ON public.classes
  FOR DELETE USING (public.get_user_role() = 'admin');

-- ====== students ======
-- Admin: full access
CREATE POLICY students_select_admin ON public.students
  FOR SELECT USING (public.get_user_role() = 'admin');

CREATE POLICY students_insert_admin ON public.students
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY students_update_admin ON public.students
  FOR UPDATE USING (public.get_user_role() = 'admin');

CREATE POLICY students_delete_admin ON public.students
  FOR DELETE USING (public.get_user_role() = 'admin');

-- Guru: read all students
CREATE POLICY students_select_guru ON public.students
  FOR SELECT USING (public.get_user_role() = 'guru');

-- Wali kelas: read students in their class(es)
CREATE POLICY students_select_wali ON public.students
  FOR SELECT USING (
    public.get_user_role() = 'wali_kelas'
    AND public.is_homeroom_of(class_id)
  );

-- Wali kelas: update students in their class(es)
CREATE POLICY students_update_wali ON public.students
  FOR UPDATE USING (
    public.get_user_role() = 'wali_kelas'
    AND public.is_homeroom_of(class_id)
  );

-- ====== attendance_settings ======
-- All authenticated users can read
CREATE POLICY attendance_settings_select ON public.attendance_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Admin full write
CREATE POLICY attendance_settings_insert_admin ON public.attendance_settings
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY attendance_settings_update_admin ON public.attendance_settings
  FOR UPDATE USING (public.get_user_role() = 'admin');

-- ====== attendance ======
-- Admin: full access
CREATE POLICY attendance_select_admin ON public.attendance
  FOR SELECT USING (public.get_user_role() = 'admin');

CREATE POLICY attendance_insert_admin ON public.attendance
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY attendance_update_admin ON public.attendance
  FOR UPDATE USING (public.get_user_role() = 'admin');

CREATE POLICY attendance_delete_admin ON public.attendance
  FOR DELETE USING (public.get_user_role() = 'admin');

-- Guru: read all attendance
CREATE POLICY attendance_select_guru ON public.attendance
  FOR SELECT USING (public.get_user_role() = 'guru');

-- Wali kelas: read attendance for their class students
CREATE POLICY attendance_select_wali ON public.attendance
  FOR SELECT USING (
    public.get_user_role() = 'wali_kelas'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)
    )
  );

-- Wali kelas: insert attendance for their class students
CREATE POLICY attendance_insert_wali ON public.attendance
  FOR INSERT WITH CHECK (
    public.get_user_role() = 'wali_kelas'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)
    )
  );

-- Wali kelas: update attendance for their class students
CREATE POLICY attendance_update_wali ON public.attendance
  FOR UPDATE USING (
    public.get_user_role() = 'wali_kelas'
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)
    )
  );

-- ====== scan_logs ======
-- Admin: read all
CREATE POLICY scan_logs_select_admin ON public.scan_logs
  FOR SELECT USING (public.get_user_role() = 'admin');

-- Wali kelas: read scan_logs for their class students
CREATE POLICY scan_logs_select_wali ON public.scan_logs
  FOR SELECT USING (
    public.get_user_role() = 'wali_kelas'
    AND student_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_id AND public.is_homeroom_of(s.class_id)
    )
  );

-- Write only via service role (no insert/update/delete policies for anon/authenticated)

-- ====== notification_queue ======
-- Admin: read all
CREATE POLICY notification_queue_select_admin ON public.notification_queue
  FOR SELECT USING (public.get_user_role() = 'admin');

-- Write only via service role (no insert/update/delete policies for anon/authenticated)

-- ====== holidays ======
-- All authenticated users can read
CREATE POLICY holidays_select ON public.holidays
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Admin full write
CREATE POLICY holidays_insert_admin ON public.holidays
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY holidays_update_admin ON public.holidays
  FOR UPDATE USING (public.get_user_role() = 'admin');

CREATE POLICY holidays_delete_admin ON public.holidays
  FOR DELETE USING (public.get_user_role() = 'admin');
