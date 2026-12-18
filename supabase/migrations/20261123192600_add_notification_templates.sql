ALTER TABLE public.attendance_settings
  ADD COLUMN template_check_in TEXT NOT NULL DEFAULT 'Yth. Orang tua/wali {nama_ortu}, {nama_siswa} ({kelas}) telah hadir di sekolah pukul {jam}.',
  ADD COLUMN template_late TEXT NOT NULL DEFAULT 'Yth. Orang tua/wali {nama_ortu}, {nama_siswa} ({kelas}) telah hadir di sekolah pukul {jam}. Keterangan: terlambat.',
  ADD COLUMN template_check_out TEXT NOT NULL DEFAULT '{nama_siswa} telah meninggalkan sekolah pukul {jam}.',
  ADD COLUMN template_absent TEXT NOT NULL DEFAULT '{nama_siswa} tidak hadir hari ini tanpa keterangan.';
