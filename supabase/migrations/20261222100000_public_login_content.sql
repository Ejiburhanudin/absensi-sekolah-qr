CREATE TABLE public.public_login_content (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  system_info TEXT NOT NULL CHECK (char_length(system_info) BETWEEN 1 AND 10000),
  cookie_policy TEXT NOT NULL CHECK (char_length(cookie_policy) BETWEEN 1 AND 10000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.public_login_content (id, system_info, cookie_policy)
VALUES (
  true,
  'Sistem Absensi Sekolah QR digunakan untuk pencatatan kehadiran dan layanan informasi sekolah. Data dan waktu absensi dikelola sesuai zona waktu Asia/Jakarta.',
  'Situs ini menggunakan cookie yang diperlukan untuk menjaga sesi login dan keamanan akun. Cookie autentikasi diperlukan agar pengguna tetap masuk saat berpindah halaman. Menghapus cookie browser akan mengakhiri sesi login.'
);

ALTER TABLE public.public_login_content ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_login_content
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.public_login_content TO anon, authenticated;
GRANT UPDATE ON public.public_login_content TO authenticated;

CREATE POLICY public_login_content_read
  ON public.public_login_content
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY public_login_content_admin_update
  ON public.public_login_content
  FOR UPDATE TO authenticated
  USING (public.get_user_role()::TEXT = 'admin')
  WITH CHECK (public.get_user_role()::TEXT = 'admin');

ALTER TABLE public.public_login_content REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime
  ADD TABLE public.public_login_content;
