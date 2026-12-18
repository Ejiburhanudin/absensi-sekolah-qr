CREATE TABLE public.class_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  lesson_number SMALLINT NOT NULL CHECK (lesson_number BETWEEN 1 AND 20),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  subject_name TEXT NOT NULL
    CHECK (char_length(btrim(subject_name)) BETWEEN 1 AND 100),
  teacher_name TEXT
    CHECK (teacher_name IS NULL OR char_length(btrim(teacher_name)) <= 100),
  room TEXT
    CHECK (room IS NULL OR char_length(btrim(room)) <= 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT class_schedule_time_order CHECK (end_time > start_time),
  CONSTRAINT class_schedule_unique_period
    UNIQUE (class_id, day_of_week, lesson_number)
);

CREATE INDEX idx_class_schedules_class_day_period
  ON public.class_schedules(class_id, day_of_week, lesson_number);

CREATE TRIGGER set_class_schedules_updated_at
  BEFORE UPDATE ON public.class_schedules
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.is_active_student_class_owner(
  p_class_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.get_user_role()::TEXT = 'siswa'
    AND EXISTS (
      SELECT 1
      FROM public.students s
      WHERE s.class_id = p_class_id
        AND s.auth_user_id = auth.uid()
        AND s.active
    )
$$;

REVOKE ALL ON FUNCTION public.is_active_student_class_owner(UUID)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_student_class_owner(UUID)
  TO authenticated;

ALTER TABLE public.class_schedules ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.class_schedules FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_schedules
  TO authenticated;

CREATE POLICY class_schedules_select
  ON public.class_schedules
  FOR SELECT
  USING (
    public.get_user_role()::TEXT = 'admin'
    OR public.is_active_student_class_owner(class_id)
  );

CREATE POLICY class_schedules_insert_admin
  ON public.class_schedules
  FOR INSERT
  WITH CHECK (public.get_user_role()::TEXT = 'admin');

CREATE POLICY class_schedules_update_admin
  ON public.class_schedules
  FOR UPDATE
  USING (public.get_user_role()::TEXT = 'admin')
  WITH CHECK (public.get_user_role()::TEXT = 'admin');

CREATE POLICY class_schedules_delete_admin
  ON public.class_schedules
  FOR DELETE
  USING (public.get_user_role()::TEXT = 'admin');
