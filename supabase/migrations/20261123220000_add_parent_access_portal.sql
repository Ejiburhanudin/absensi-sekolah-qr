ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'parent_portal';

ALTER TABLE public.attendance_settings
  ADD COLUMN template_parent_portal TEXT NOT NULL DEFAULT
    'Yth. Orang tua/wali {nama_ortu}, pantau kehadiran {nama_siswa} ({kelas}) melalui tautan pribadi ini: {link}';

CREATE TABLE public.parent_access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  CONSTRAINT parent_access_token_expiry_after_creation
    CHECK (expires_at > created_at)
);

CREATE INDEX idx_parent_access_tokens_student_created
  ON public.parent_access_tokens(student_id, created_at DESC);

ALTER TABLE public.parent_access_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parent_access_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.parent_access_tokens TO service_role;
