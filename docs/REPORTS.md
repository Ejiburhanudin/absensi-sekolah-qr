# Dashboard, laporan, dan pengaturan sekolah

## Database

Jalankan migration Supabase secara berurutan, termasuk:

- `20261123192600_add_notification_templates.sql`
- `20261123200000_admin_reports_and_school_settings.sql`
- `20261207200000_fix_attendance_report_school_days.sql`

Migration laporan menambahkan `school_name` dan `principal_name` ke
`attendance_settings`, fungsi dashboard admin, dan fungsi agregasi laporan.
Fungsi memakai `SECURITY INVOKER`, pembatasan peran/kelas, serta validasi bahwa
rentang berada dalam satu tahun ajaran dan tidak melebihi 366 hari.
Migration perbaikan laporan harus dijalankan setelah migration laporan awal.
Migration ini memperbaiki pemeriksaan hari sekolah pada rekap bulanan per siswa
dan rekap per kelas; tanpa itu PostgreSQL dapat gagal dengan error
`operator does not exist: integer = integer[]`.

Halaman `/laporan` menyediakan laporan harian per kelas, laporan bulanan per
siswa, serta rekap per kelas. Admin dapat memilih semua kelas; guru dan wali
kelas hanya dapat melihat data kelas yang ditugaskan kepada mereka.

## Ekspor

Endpoint ekspor:

- `GET /api/reports/export/excel`
- `GET /api/reports/export/pdf`

Parameter yang didukung: `type` (`daily`, `monthly`, atau `classes`),
`date_from`, `date_to`, `class_id`, dan `status`. Laporan bulanan memakai bulan
dari `date_from` dan selalu menampilkan kolom tanggal 1–31. Data diagregasi di
fungsi SQL, dipaginasi di server, lalu ExcelJS/PDF di-stream sebagai unduhan.
Guru dapat melihat laporan tetapi tidak dapat mengunduh ekspor; wali kelas hanya
dapat mengekspor kelas binaannya.

Untuk rekap bulanan, footer Excel/PDF mengambil jumlah status dari fungsi SQL.
Bandingkan angka tersebut dengan query manual berikut di SQL Editor Supabase
(ganti UUID dan bulan dengan kelas/periode yang diuji):

```sql
SELECT
  COUNT(*) FILTER (WHERE a.status = 'hadir') AS hadir,
  COUNT(*) FILTER (WHERE a.status = 'terlambat') AS terlambat,
  COUNT(*) FILTER (WHERE a.status = 'izin') AS izin,
  COUNT(*) FILTER (WHERE a.status = 'sakit') AS sakit,
  COUNT(*) FILTER (WHERE a.status = 'alpa') AS alpa
FROM public.attendance a
JOIN public.students s ON s.id = a.student_id
WHERE s.class_id = 'GANTI-DENGAN-UUID-KELAS'::UUID
  AND s.active
  AND a.date BETWEEN DATE '2026-11-01' AND DATE '2026-11-30';
```

Lima kolom hasil SQL harus sama dengan baris `TOTAL` pada kolom H/T/I/S/A.
Query manual ini hanya membaca siswa aktif di kelas tersebut, sama seperti
rekap bulanan. Tidak ada kredensial database atau data fixture di repository.

## Tes akses wali kelas

Dengan migration sudah diterapkan dan access token uji wali kelas A serta UUID
kelas milik wali kelas B, jalankan `npm run test:report-access` dengan
environment `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`TEST_WALI_A_ACCESS_TOKEN`, dan `TEST_CLASS_B_ID`. Tes mengirim RPC langsung
dan mengharapkan HTTP 403.

Untuk tes ekspor bulanan integrasi, siapkan server lokal dan kelas fixture
dengan 30 siswa aktif. `npm run test:monthly-export` memakai environment
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`TEST_ADMIN_ACCESS_TOKEN`, `TEST_SESSION_COOKIE`, `TEST_MONTHLY_CLASS_ID`,
`TEST_REPORT_YEAR`, dan `TEST_REPORT_MONTH`. Script membaca status mentah via
REST sebagai pembanding, memeriksa workbook 31 tanggal dan total status, lalu
memastikan endpoint PDF mengembalikan dokumen PDF.
