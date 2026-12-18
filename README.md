This project adalah aplikasi absensi siswa berbasis Next.js dan Supabase, dengan
pemindaian QR, absensi manual wali kelas, laporan, dan antrean notifikasi. Zona
waktu aplikasi adalah `Asia/Jakarta`.

## Prasyarat

- Node.js 20.9 atau lebih baru dan npm.
- Proyek Supabase untuk lingkungan pengembangan atau sekolah.
- Untuk tes UI otomatis: Chromium Playwright serta Supabase lokal yang telah
  dimigrasikan dan di-seed.

## Instalasi dan konfigurasi lokal

```powershell
npm install
Copy-Item .env.example .env.local
```

Isi `.env.local` dengan nilai dari **proyek pengembangan Supabase**. Jangan
menaruh nilai rahasia di Git, screenshot, atau bundle browser.

| Variabel | Kegunaan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL Supabase; dipakai browser dan server. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci publik Supabase; dipakai browser dan server. |
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci server-only untuk pekerjaan administratif dan cron. |
| `QR_SIGNING_SECRET` | Rahasia HMAC QR server-only; gunakan nilai acak kuat. |
| `WA_API_URL`, `WA_API_TOKEN` | Gateway WhatsApp server-only; tidak diperlukan untuk mock. |
| `WA_MOCK` | Biarkan `true` selama pengembangan; pesan hanya masuk log. |
| `CRON_SECRET` | Bearer secret untuk kedua endpoint cron. |
| `APP_TIMEZONE` | Zona waktu server; gunakan `Asia/Jakarta`. |
| `APP_BASE_URL` | Origin aplikasi untuk tautan portal, mis. `https://absensi.example.id` (server-only). |

Jalankan server pengembangan:

```powershell
npm run dev
```

Buka `http://localhost:3000`. Halaman `http://localhost:3000/demo` menampilkan
pratinjau lokal dengan data sintetis saja; halaman ini tidak terhubung ke
Supabase dan tidak tersedia pada production. Periksa konfigurasi dan build
lokal dengan:

```powershell
npm run lint
npm test
npm run build
```

## Migrasi dan seed database

Jalankan file di `supabase/migrations/` **berurutan menurut timestamp** pada
database pengembangan/tes. Gunakan Supabase CLI lokal (`supabase db reset`
setelah konfigurasi lokal tersedia) atau SQL Editor pada proyek pengembangan.
Jangan menjalankan seed contoh pada database produksi.

Setelah semua migration diterapkan, jalankan `supabase/seed.sql` satu kali pada
database kosong. Seed membuat pengaturan default, tahun ajaran 2026/2027,
tiga kelas, dan 30 siswa contoh. Seed tidak membuat akun Auth atau profil,
dan tidak idempoten untuk kelas/siswa; gunakan hanya pada database lokal baru.

Di Supabase Dashboard, buat akun Auth untuk staf dan salin UUID-nya. Buat profil
admin pertama melalui SQL Editor (ganti nilai contoh):

```sql
INSERT INTO public.profiles (id, full_name, role, active)
VALUES ('UUID-AUTH-USER'::uuid, 'Administrator Sekolah', 'admin', true)
ON CONFLICT (id) DO UPDATE
SET full_name = EXCLUDED.full_name, role = 'admin', active = true;
```

Masuk sebagai admin, lalu buat akun guru/wali kelas, atur kelas binaan, dan
lengkapi Pengaturan sekolah sebelum operasional.

## Pemakaian harian

- **Impor siswa:** buka **Siswa → Impor CSV**. Gunakan template yang diunduh;
  nama kelas harus sama dengan kelas di aplikasi.
- **Kartu QR:** buka **Cetak Kartu**, pilih kelas/siswa, lalu unduh atau cetak
  PDF. Simpan kartu dan QR secara aman; QR hanya memuat ID siswa bertanda tangan.
- **Pemindaian:** buka **Scanner**, pilih Kamera atau Scanner USB. Isi label
  perangkat; waktu absensi ditentukan server.
- **Absensi manual wali kelas:** buka **Absensi Manual**, pilih tanggal, isi
  status/catatan, kemudian simpan.
- **Laporan:** buka **Laporan** untuk melihat atau mengunduh XLSX/PDF.
- **WhatsApp:** selama pengujian pertahankan `WA_MOCK=true`. Jangan set gateway
  nyata atau mengirim pesan nyata tanpa persetujuan operasional.

## Cron notifikasi dan alpa

Siapkan `CRON_SECRET` di environment hosting dan jadwalkan:

- `GET /api/cron/process-notifications`
- `GET /api/cron/process-absences`

Panduan jadwal Vercel Cron / Supabase `pg_cron` ada di [docs/CRON.md](./docs/CRON.md).

## Tes Playwright lokal

Tes E2E mengubah sementara jam absensi, menambahkan siswa fixture, dan
memulihkannya setelah selesai. Guard di tes menolak URL aplikasi atau Supabase
non-lokal. Jangan mengisi variabel E2E dengan akun/URL produksi.

Siapkan local Supabase dari migration dan seed, lalu buat akun Auth admin dan
wali kelas lokal. Setelah menyalin UUID Auth, buat profil wali dan tugaskan
kelas seed melalui SQL Editor:

```sql
INSERT INTO public.profiles (id, full_name, role, active)
VALUES ('UUID-AUTH-WALI'::uuid, 'Wali Kelas Tes', 'wali_kelas', true)
ON CONFLICT (id) DO UPDATE
SET full_name = EXCLUDED.full_name, role = 'wali_kelas', active = true;

UPDATE public.classes
SET homeroom_teacher_id = 'UUID-AUTH-WALI'::uuid
WHERE id = 'c0000000-0000-0000-0000-000000000001';
```

Isi `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_WALI_EMAIL`,
`E2E_WALI_PASSWORD`, serta `E2E_WALI_CLASS_ID` (ID kelas `7A` di atas) di
`.env.local`, kemudian:

```powershell
npx playwright install chromium
npm run test:e2e
```

Playwright menjalankan Next.js di `127.0.0.1:3100`. Tes E2E menggunakan service
role key hanya di proses Node lokal untuk fixture dan cleanup, tidak pernah
melalui browser.

## Deploy ke Vercel dan Supabase

1. Siapkan proyek Supabase dan backup awal. Terapkan seluruh migration dengan
   urutan timestamp, lalu buat akun admin pertama sesuai langkah di atas.
2. Impor repository ke Vercel. Atur environment variables untuk setiap target
   deployment. `NEXT_PUBLIC_SUPABASE_URL` harus tersedia saat build agar CSP
   mengizinkan koneksi hanya ke origin Supabase yang benar.
3. Simpan service role key, QR signing secret, dan cron secret sebagai variabel
   server-only di Vercel. Jangan memberi awalan `NEXT_PUBLIC_` pada secret.
   Atur `APP_BASE_URL` ke origin HTTPS deployment agar tautan orang tua benar.
4. Biarkan `WA_MOCK=true` pada preview dan awal production. Gateway sungguhan
   memerlukan persetujuan tersendiri, credential yang valid, serta uji terkendali.
5. Atur Vercel Cron dan pastikan `CRON_SECRET` tersedia. Jalankan lint, unit
   test, dan build sebelum rilis. Tidak ada proses deploy otomatis dari repo ini.
6. Setelah rilis, periksa login, role, pemindaian, zona waktu, queue cron,
   backup, dan akses kelas dengan akun uji yang berwenang.

## Checklist hari pertama operasional

- [ ] Pastikan migration selesai, backup dapat diakses, serta akun admin aktif.
- [ ] Isi nama sekolah, jam absensi, hari sekolah, hari libur, dan data kepala
      sekolah pada Pengaturan.
- [ ] Impor siswa dan cocokkan jumlah/NIS serta kelas; periksa opt-in WhatsApp.
- [ ] Buat tautan portal orang tua untuk siswa yang membutuhkan dan bagikan
      hanya ke wali yang benar; tautan hanya ditampilkan sekali.
- [ ] Buat akun guru/wali kelas dan verifikasi penugasan kelas.
- [ ] Cetak kartu untuk kelas uji, pindai dengan kamera dan scanner USB.
- [ ] Uji absensi manual, dashboard, dan ekspor dengan rentang tanggal terbatas.
- [ ] Pastikan status antrean cron berjalan; gunakan `WA_MOCK=true` sampai
      pengiriman sungguhan disetujui.
- [ ] Siapkan perangkat gerbang, jaringan cadangan, catu daya, dan petugas
      cadangan; pastikan scanner berhenti saat koneksi putus.
- [ ] Tinjau akses akun, penyimpanan secret, dan prosedur backup/pemulihan di
      [docs/BACKUP.md](./docs/BACKUP.md).
