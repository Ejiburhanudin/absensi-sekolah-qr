# PROJECT_CONTEXT.md

> Dokumen ini adalah **single source of truth** untuk semua keputusan arsitektur proyek **Absensi Sekolah QR**. Semua sesi pengembangan harus merujuk ke dokumen ini.

---

## 1. Ringkasan Proyek

Sistem absensi sekolah berbasis QR code menggunakan Next.js dan Supabase. Guru memindai QR code siswa untuk mencatat kehadiran. Orang tua menerima notifikasi via WhatsApp.

---

## 2. Tech Stack

| Layer        | Teknologi                               | Versi  |
| ------------ | --------------------------------------- | ------ |
| Framework    | Next.js (App Router, TypeScript strict) | 16.4.6 |
| Runtime      | React                                   | 19.3.0 |
| Styling      | Tailwind CSS                            | 4.3.3  |
| Komponen UI  | shadcn/ui                               | Latest |
| Backend/Auth | Supabase via `@supabase/ssr`            | 0.12.7 |
| Validasi     | zod                                     | 4.6.7  |
| Linting      | ESLint (next config)                    | 9.x    |
| Formatting   | Prettier + prettier-plugin-tailwindcss  | Latest |

---

## 3. Peran Pengguna (Roles)

| Peran        | Akses                                                              | Login    |
| ------------ | ------------------------------------------------------------------ | -------- |
| `admin`      | Kelola semua data: tahun ajaran, kelas, siswa, pengaturan, laporan | ✅ Ya    |
| `guru`       | Scan QR, input absensi manual, lihat laporan kelas yang diajar     | ✅ Ya    |
| `wali_kelas` | Semua akses guru + kelola siswa di kelasnya, rekap kelas           | ✅ Ya    |
| `siswa`      | Melihat profil dan riwayat absensinya sendiri                      | ✅ NIS + kata sandi |
| Orang tua    | Read-only untuk kehadiran satu siswa lewat tautan pribadi ber-token | ❌ Tidak |

Penugasan kelas untuk guru dan wali kelas disimpan pada
`classes.homeroom_teacher_id`. Admin menetapkan kelas melalui menu Kelas.
Satu akun guru/wali kelas dapat ditugaskan ke beberapa kelas dengan memilih
akun yang sama pada masing-masing kelas; satu kelas memiliki satu akun
penanggung jawab. Guru/wali kelas dapat melakukan absensi manual maupun scan
QR serta melihat laporan hanya untuk kelas yang ditugaskan; kelas yang dibuat
otomatis saat impor CSV perlu ditugaskan secara manual. Terapkan migration
akses guru terbaru ke Supabase sebelum mengaktifkan akses tersebut.
Dashboard guru merangkum jumlah kelas, siswa aktif, dan status absensi hari
ini untuk seluruh kelas yang ditugaskan; guru juga dapat membuka daftar
kehadiran menurut kelas dan tanggal serta menuju absensi manual atau scanner QR.

---

## 4. Skema Database

### Tabel

| Tabel                 | Deskripsi                                                                  |
| --------------------- | -------------------------------------------------------------------------- |
| `profiles`            | Data profil pengguna. Terhubung ke `auth.users`. |
| `academic_years`      | Tahun ajaran (misal: 2026/2027), semester, tanggal mulai & selesai.        |
| `classes`             | Kelas (misal: 7A, 8B). Relasi ke tahun ajaran dan wali kelas.              |
| `students`            | Data siswa: nama, NIS, kelas, nomor WA orang tua.                          |
| `attendance_settings` | Pengaturan waktu absensi, notifikasi, dan template pesan WhatsApp.         |
| `public_login_content` | Informasi sistem dan kebijakan cookie yang dapat diperbarui admin dan dibaca publik. |
| `attendance`          | Rekaman absensi: satu baris per siswa per hari.                            |
| `attendance_correction_requests` | Permintaan perubahan status absensi dari siswa dan keputusan admin. |
| `class_schedules` | Jadwal mata pelajaran per kelas, hari, dan jam pelajaran. |
| `school_announcements` | Pengumuman/tugas untuk seluruh sekolah atau kelas tertentu. |
| `student_notifications` | Notifikasi keputusan koreksi absensi yang dibaca siswa secara manual. |
| `student_announcement_reads` | Status baca pengumuman/tugas untuk setiap siswa. |
| `scan_logs`           | Log audit scan QR; payload mentah tidak disimpan.                          |
| `notification_queue`  | Antrian notifikasi WhatsApp ke orang tua.                                  |
| `holidays`            | Hari libur / tanggal non-aktif absensi.                                    |
| `parent_access_tokens` | Hash token akses portal orang tua; tidak menyimpan token mentah.           |
| `audit_logs`           | Snapshot immutable perubahan data penting, dengan nomor WA dimasker.      |
| `parent_access_tokens` | Hash token akses portal orang tua; tidak menyimpan token mentah.           |

### Constraint Penting

- **Unique**: `attendance(student_id, date)` — satu baris per siswa per hari.
- Penghapusan permanen siswa oleh admin menghapus catatan absensi, token orang
  tua, dan antrean notifikasi terkait melalui foreign key cascade. Perubahan
  tercatat di audit log; untuk mempertahankan data, nonaktifkan siswa.
- **Status absensi** (enum): `hadir`, `terlambat`, `izin`, `sakit`, `alpa`.
- Template pesan WhatsApp disimpan pada `attendance_settings`; perubahan kolom
  template menggunakan migration Supabase.
- Pengiriman WhatsApp berjalan melalui antrean dan cron job server. Gunakan
  `WA_MOCK=true` selama pengembangan agar pesan hanya ditulis ke log.
- Adapter WhatsApp mendukung Meta Cloud API Messages endpoint dan mengirim
  pesan antrean melalui template Utility berstatus `APPROVED` dengan satu
  parameter posisional `{{1}}`. Endpoint di `WA_API_URL` harus berbentuk
  `https://graph.facebook.com/v<VERSI>/<PHONE_NUMBER_ID>/messages`. Konfigurasi
  mencakup `WA_API_TOKEN`, `WA_TEMPLATE_NAME`, dan opsional
  `WA_TEMPLATE_LANGUAGE` (default `id`). Pengiriman nyata hanya aktif pada
  production dengan `WA_MOCK=false`; panduan ada di `docs/CRON.md`.
- Portal orang tua memakai tautan ber-token acak; hanya hash SHA-256 token yang
  tersimpan pada `parent_access_tokens`. Tautan berlaku sampai akhir tahun
  ajaran siswa dan dapat dicabut.
- `audit_logs` mencatat insert/update/delete pada `students`, `attendance`,
  `attendance_settings`, `classes`, `profiles`, dan `parent_access_tokens`
  melalui trigger database. Nomor `parent_phone` hanya menyimpan empat digit
  terakhir dan `token_hash` tidak pernah masuk snapshot. Admin dapat membaca
  log; perubahan/penghapusan ditolak. Wali kelas membaca riwayat status absensi
  hanya melalui `get_attendance_audit_history`, yang membatasi hasil ke kelas
  binaannya.
- Admin memantau hasil seluruh scan QR melalui `/monitoring-scan`, termasuk
  waktu WIB, siswa yang teridentifikasi, label perangkat, status online/offline,
  dan penanda waktu mencurigakan. Data dapat difilter berdasarkan rentang
  tanggal, hasil, dan label perangkat serta dipaginasi. Halaman hanya membaca
  `scan_logs` melalui RLS admin; payload mentah dan hash payload tidak
  ditampilkan.
- Akun siswa dibuat administrator dari menu Siswa dan ditautkan satu-ke-satu
  melalui `students.auth_user_id`. Login siswa memakai NIS; alias email Auth
  internal dibuat sebagai SHA-256 dan berdomain non-pengiriman `.invalid`.
  Kata sandi sementara ditampilkan satu kali dan harus diganti saat login
  pertama. Admin dapat mereset kata sandi akun dan memberikan kata sandi
  sementara baru yang juga harus diganti saat masuk berikutnya. Siswa dapat
  mengubah kata sandi dari menu akun setelah login. RLS
  mengizinkan siswa melihat profil portal dan absensinya sendiri saja; siswa
  tidak dapat menulis data absensi.
- Admin membuat akun guru/wali kelas melalui `/guru`. Kata sandi awal dan hasil
  reset dibuat secara acak kuat dan hanya ditampilkan sekali pada layar admin.
  Reset segera membatalkan kata sandi lama; admin harus menyalin dan
  menyampaikan kata sandi baru kepada guru.
- Guru, wali kelas, dan admin dapat meminta tautan reset sandi melalui `/lupa-sandi`
  menggunakan email akun. Tautan Supabase mengarah ke `/reset-sandi`; URL aplikasi
  harus didaftarkan pada Redirect URLs Supabase Auth dan pengiriman email Auth
  harus dikonfigurasi. Siswa masuk menggunakan NIS tanpa email yang dapat
  menerima pesan, sehingga reset siswa dilakukan admin dari menu Siswa.
- Konten Informasi Sistem dan Kebijakan Cookie untuk halaman login dikelola admin
  dari `/pengaturan`, disimpan di `public_login_content`, dapat dibaca publik,
  dan dikirim ke halaman `/informasi-sistem` melalui Supabase Realtime. Terapkan
  migration `20261222100000_public_login_content.sql` terlebih dahulu.
- Siswa hanya dapat meminta koreksi untuk catatan absensinya sendiri. Hanya ada
  satu permintaan pending per catatan. Admin menerima/menolak permintaan;
  guru/wali kelas juga dapat menerima/menolak permintaan untuk siswa di kelas
  yang ditugaskan;
  persetujuan memperbarui status dalam transaksi database, menambahkan alasan
  pada catatan absensi, dan perubahan absensi tercatat di audit log.
- Riwayat koreksi siswa tersedia penuh di `/permintaan-saya`, dengan filter
  status dan pagination. RLS tetap membatasi hasil ke catatan absensi siswa
  yang sedang login.
- Admin mengelola pengumuman dan tugas melalui `/pengumuman`. Konten dapat
  dipublikasikan untuk seluruh sekolah atau kelas tertentu; hanya tugas yang
  dapat memiliki tenggat. Guru dan wali kelas dapat membuat, mengubah, dan
  menghapus konten miliknya sendiri untuk kelas yang ditugaskan; mereka tidak
  dapat menerbitkan konten seluruh sekolah atau mengubah konten buatan admin.
  Maksimal 10 pengumuman terbit untuk seluruh sekolah terbaru tampil di panel
  carousel samping halaman `/login`; pengumuman kelas, draf, dan tugas tidak
  ditampilkan di panel publik. Admin dapat menggeser kartu atau memakai tombol
  navigasi carousel.
  Siswa melihat konten terbit yang sesuai kelasnya di `/pengumuman-siswa`; RLS
  menyembunyikan draf dan konten kelas lain. Terapkan migration
  `20261206190000_teacher_announcements.sql` untuk mengaktifkan akses guru.
- Menu Pengumuman & Tugas siswa menampilkan badge jumlah konten terbit yang
  belum dibaca (maksimal 100 konten terbaru, sesuai daftar yang ditampilkan).
  Saat siswa membuka halaman, status baca konten yang terlihat disimpan per
  siswa dan badge diperbarui. RLS hanya mengizinkan siswa melihat status baca
  miliknya dan menandai konten yang memang dapat diakses.
- Menu Notifikasi siswa menampilkan badge jumlah keputusan koreksi yang belum
  dibaca (maksimal 100 notifikasi terbaru). Notifikasi dibuat ketika admin
  menyetujui atau menolak permintaan koreksi; status baca berubah melalui aksi
  siswa pada halaman `/pemberitahuan`.
- Guru dan wali kelas melihat badge jumlah permintaan koreksi baru dari kelas
  yang ditugaskan. Permintaan yang tampil sebagai pending ditandai terbaca saat
  halaman `/permintaan-absensi` dibuka. Status baca disimpan per pengguna dan
  permintaan pada `attendance_correction_request_reads`; terapkan migration
  `20261210100000_teacher_correction_request_reads.sql`.
- Admin melihat badge jumlah permintaan yang masih menunggu peninjauan. Badge
  permintaan koreksi admin dan guru diperbarui otomatis setiap 15 detik selama
  halaman dashboard terbuka.
- Keputusan admin atas permintaan koreksi membuat notifikasi permanen di
  `student_notifications`. Siswa membuka `/pemberitahuan` dan menandainya
  dibaca sendiri; identitas pemilik ditentukan dari sesi Auth, bukan ID yang
  dikirim browser.
- Siswa dapat memperbarui hanya nama dan nomor WhatsApp orang tua/wali melalui
  `/profil-wali`. RPC membatasi perubahan ke baris siswa yang terikat dengan
  akun aktif tersebut. Nomor dinormalisasi ke format `62...`; perubahan tetap
  tercatat di audit log dengan nomor telepon dimasker.
- Siswa dapat melihat nama, NIS, dan kelasnya pada `/profil-saya`. Identitas
  tersebut bersifat hanya-baca bagi siswa; koreksi data dilakukan administrator.
  Siswa juga dapat mengunggah, mengganti, atau menghapus foto profil dari
  halaman tersebut. Foto memakai bucket privat yang sama dengan kartu QR dan
  dapat dikelola hanya untuk akun siswa yang sedang login. Foto yang sama juga
  ditampilkan pada avatar sidebar dan header akun siswa.
- Rekap siswa menghitung seluruh catatan absensinya yang tersedia. Tingkat
  kehadiran adalah jumlah `hadir` dan `terlambat` dibagi seluruh catatan
  absensi; angka ini tidak menghitung hari sekolah yang belum memiliki catatan.
- Siswa dapat membuka `/rekap-saya` untuk melihat dan mencetak seluruh riwayat
  absensinya atau menyimpannya sebagai PDF dari dialog cetak browser. Data
  diambil khusus untuk siswa yang sedang login, dipaginasi di server, dan
  dapat difilter berdasarkan rentang tanggal.
- Siswa dapat melihat dan mencetak QR absensinya sendiri melalui `/kartu-saya`.
  Endpoint QR memverifikasi kepemilikan lewat `get_student_portal_profile`;
  akses siswa ke QR lain ditolak, dan QR untuk sesi siswa tidak di-cache.
- Terapkan migration `20261205143000_student_accounts.sql` ke Supabase sebelum
  membuat akun siswa atau mengaktifkan login NIS.
- Terapkan juga migration `20261205152000_attendance_correction_requests.sql`
  sebelum menggunakan pengajuan koreksi.
- Terapkan migration `20261207192000_teacher_review_attendance_corrections.sql`
  untuk mengizinkan guru/wali kelas meninjau permintaan koreksi sesuai kelas
  yang ditugaskan.
- Jadwal pelajaran dikelola admin serta guru/wali kelas dari menu Jadwal
  Pelajaran. Guru/wali kelas hanya dapat mengelola kelas yang ditugaskan melalui
  `classes.homeroom_teacher_id`. Dashboard siswa hanya menampilkan jadwal untuk
  hari berjalan berdasarkan kalender WIB (Asia/Jakarta), dan berganti otomatis
  saat hari baru dimulai. Jadwal lengkap mingguan tetap tersedia pada halaman
  pengelolaan admin/guru. Perubahan tersimpan menjadi sumber jadwal yang
  langsung dibaca portal siswa saat dibuka/dimuat ulang, bukan notifikasi push.
  Nama mata pelajaran, guru, dan ruang adalah teks; sistem tidak
  mengarang jadwal atau menyediakan katalog mata pelajaran.
- Terapkan migration `20261205160000_class_schedules.sql` setelah migration
  akun siswa dan koreksi absensi sebelum memakai menu jadwal. Migration
  membatasi siswa hanya dapat membaca jadwal kelasnya melalui RLS.
- Terapkan migration `20261207174000_teacher_class_schedules.sql` setelah
  migration jadwal untuk mengizinkan guru/wali kelas membaca dan mengelola
  jadwal hanya pada kelas yang ditugaskan.
- Terapkan migration `20261205180000_student_portal_extensions.sql` setelah
  migration akun siswa, koreksi absensi, dan jadwal kelas untuk mengaktifkan
  pengumuman, notifikasi keputusan koreksi, dan pengubahan kontak orang tua/wali.
  Jika migration dijalankan melalui SQL Editor Supabase, jalankan seluruh isi
  file tersebut satu kali sebelum memakai menu portal terkait.
- Terapkan migration `20261207180000_student_announcement_reads.sql` setelah
  migration portal siswa untuk mengaktifkan hitung dan status baca pengumuman.
- Jika migration status baca versi awal sudah diterapkan, jalankan juga
  `20261207183000_fix_student_announcement_reads_rls.sql` untuk memperbaiki
  policy insert yang memeriksa kelas siswa melalui helper RLS.
- Kebijakan dan prosedur ekspor arsip audit manual didokumentasikan di
  `docs/AUDIT.md`. Retensi tidak berjalan otomatis dan data log tidak dihapus.

---

## 5. QR Code

- **Format payload**: `v1.<student_id>.<qr_version>.<hmac_sha256_base64url>`
- **Signing**: Menggunakan `QR_SIGNING_SECRET` (HMAC-SHA256).
- **Verifikasi**: Dilakukan **HANYA di server** (Server Action / Route Handler).
- **Keamanan**: QR code bersifat statis per siswa. HMAC mencegah pemalsuan payload.
- Halaman kartu `/cetak-kartu` dan `/kartu-saya` memakai desain ungu-magenta
  yang sama dan mendukung foto JPEG/PNG/WebP yang dikompres di browser. Foto
  disimpan di bucket privat Supabase Storage `student-card-photos` dengan key
  berbasis ID siswa. Foto dapat diganti oleh admin/wali kelas sesuai cakupan
  kelas atau siswa pemilik akun melalui endpoint server terotorisasi.
  Terapkan migration `20261205210700_student_card_photos.sql` sebelum
  mengaktifkan unggah foto. Guru dan wali kelas dapat mengelola foto profil
  akun sendiri melalui `/profil-saya`; objek foto akun disimpan pada bucket
  privat yang sama dengan prefix terpisah dan ditampilkan pada sidebar/header.

### Scanner Offline / PWA

- Halaman `/scanner` dapat tetap mencatat scan ketika koneksi terputus. Hasil
  langsung ditandai **belum diverifikasi**; HMAC tidak pernah diverifikasi di
  browser.
- Saat online, IndexedDB hanya menyimpan cache roster aktif dengan kolom
  `id`, `name`, `class`, dan `qr_version`. Roster tidak memuat secret,
  `parent_name`, atau `parent_phone`.
- Scan offline disimpan di IndexedDB dengan payload mentah, `device_label`,
  `client_timestamp`, dan UUID `idempotency_key`. Payload mentah hanya berada
  di perangkat; `scan_logs` tetap menyimpan hash payload.
- Waktu scan offline memakai jam perangkat yang dikoreksi dengan selisih
  terhadap waktu server dari `GET /api/scan/batch`. Sinkronisasi menolak waktu
  di masa depan atau lebih tua dari 24 jam dan mencatatnya sebagai
  `is_suspicious`.
- `POST /api/scan/batch` memproses item berurutan berdasarkan
  `client_timestamp`, memverifikasi HMAC di server, dan menggunakan
  `idempotency_key` agar pengiriman ulang tidak mengulang absensi maupun
  notifikasi. Notifikasi antrean dibuat hanya setelah scan offline diterima
  saat sinkronisasi.
- PWA `/scanner` menggunakan `public/scanner.webmanifest` dan
  `public/sw.js`. Service worker menyimpan shell HTML `/scanner` setelah
  berhasil dimuat saat online serta aset statis yang diminta, termasuk
  `public/zxing_reader.wasm` agar pemindai kamera tidak bergantung pada CDN
  eksternal dan tetap dapat menginisialisasi pembaca QR saat offline. Roster
  siswa diambil terpisah dari `GET /api/scan/batch` dengan RLS dan hanya
  disimpan di IndexedDB. Service worker tidak menyimpan respons API atau
  payload scan di Cache Storage. Service worker PWA hanya didaftarkan pada
  production; di development registrasi `/scanner` dan cache `scanner-shell-*`
  dibersihkan agar tidak menyajikan bundle Next.js lama selama Fast Refresh.
- Mode kamera menggunakan `getUserMedia` dari browser dan memerlukan izin
  kamera pada origin aplikasi. CSP mengizinkan media `http:` hanya saat
  development untuk mengakomodasi sumber kamera lokal browser; production
  tetap membatasi media ke origin sendiri, `blob:`, dan `mediastream:`.
- Mode scanner USB menerima input keyboard-wedge dan memproses payload saat
  tombol Enter diterima. Penangkapan tombol tetap berfungsi meskipun fokus
  sempat berpindah dari input scanner tersembunyi.
- Hasil scan dibacakan melalui Web Speech API browser dalam Bahasa Indonesia;
  scan offline diumumkan sebagai belum diverifikasi sampai sinkronisasi server.

---

## 6. Zona Waktu & Bahasa

| Aspek               | Nilai                                             |
| ------------------- | ------------------------------------------------- |
| Zona waktu aplikasi | `Asia/Jakarta` (WIB, UTC+7)                       |
| Bahasa UI           | **Indonesia**                                     |
| Identifier kode     | **Inggris** (nama variabel, fungsi, tabel, kolom) |

---

## 7. Keamanan

- **Row Level Security (RLS)**: Semua akses data melalui RLS. Tidak ada query tanpa policy.
- Akses guru dan wali kelas ke siswa, absensi, scanner, dan laporan dibatasi
  pada kelas yang ditugaskan melalui `classes.homeroom_teacher_id`.
- Menu `/laporan` menyediakan laporan harian per kelas, bulanan per siswa, dan
  rekap per kelas. Admin dapat memilih semua kelas; guru/wali kelas hanya dapat
  melihat kelas yang ditugaskan. Terapkan migration
  `20261207200000_fix_attendance_report_school_days.sql` untuk memperbaiki
  pencocokan array hari sekolah pada rekap bulanan dan rekap kelas.
- Admin mengatur waktu absensi dalam format 24 jam `HH:MM` (00:00–23:59) pada
  `/pengaturan`. Batas waktu harus berurutan: mulai masuk < batas tepat waktu
  < akhir jam masuk ≤ mulai jam pulang. Validasi ini menjaga alur scan check-in,
  terlambat, dan check-out tetap konsisten.
- **Service role key**: Hanya digunakan di **server-side** (Server Actions, Route Handlers, CRON jobs). Tidak pernah diekspos ke client.
- **Supabase client**: Browser client menggunakan `anon key` saja.
- `parent_access_tokens` mengaktifkan RLS tanpa policy untuk `anon` atau
  `authenticated`; hanya operasi server dengan service role yang dapat
  membaca/menulisnya. Portal memfilter semua data berdasarkan `student_id` dari
  token yang tervalidasi. Halaman `/p/[token]` tidak meminta login, tidak
  memuat data siswa lain, memakai `noindex`/`no-referrer`, dan membatasi akses
  per alamat IP.
- Template antrean WA untuk tautan hanya menyimpan placeholder `{link}`.
  Token baru dibuat server saat cron mengirim; log mock menyamarkan token.

---

## 8. Konvensi Kode

### Validasi

- Semua **Server Actions** dan **Route Handlers** harus divalidasi dengan `zod`.
- Input dari client tidak pernah dipercaya tanpa validasi.

### Komponen

- Komponen UI reusable ditempatkan di `src/components/`.
- Komponen shadcn/ui di `src/components/ui/`.

### Dependency

- **Tidak boleh** menambah library di luar daftar yang disetujui tanpa persetujuan eksplisit.
- Daftar dependency yang disetujui:
  - `next`, `react`, `react-dom`
  - `@supabase/ssr`, `@supabase/supabase-js`
  - `zod`
  - `tailwindcss`, `@tailwindcss/turbopack`
  - `eslint`, `eslint-config-next`
  - `prettier`, `prettier-plugin-tailwindcss`
  - `typescript`
  - `shadcn/ui` (CLI + komponen)

### Struktur Folder

```
src/
├── app/              # Pages, layouts, route handlers (App Router)
├── components/       # Komponen UI reusable
│   └── ui/           # shadcn/ui components
├── lib/
│   ├── supabase/     # Supabase clients (client, server, middleware)
│   ├── qr/           # QR signing & verification
│   ├── wa/           # WhatsApp API integration
│   └── attendance/   # Attendance business logic
└── types/            # TypeScript types & Zod schemas

supabase/
└── migrations/       # SQL migration files

docs/
└── PROJECT_CONTEXT.md  # Dokumen ini
```

---

## 9. Environment Variables

| Variabel                        | Deskripsi                              | Sisi            |
| ------------------------------- | -------------------------------------- | --------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | URL proyek Supabase                    | Client + Server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase                      | Client + Server |
| `SUPABASE_SERVICE_ROLE_KEY`     | Service role key Supabase              | **Server only** |
| `QR_SIGNING_SECRET`             | Secret untuk HMAC-SHA256 QR payload    | **Server only** |
| `WA_API_URL`                    | URL API WhatsApp gateway               | **Server only** |
| `WA_API_TOKEN`                  | Token autentikasi API WhatsApp         | **Server only** |
| `WA_TEMPLATE_NAME`                | Nama template Utility Meta yang disetujui | **Server only** |
| `WA_TEMPLATE_LANGUAGE`            | Kode bahasa template WhatsApp (default `id`) | **Server only** |
| `CRON_SECRET`                   | Secret untuk autentikasi CRON endpoint | **Server only** |
| `APP_TIMEZONE`                  | Zona waktu aplikasi (`Asia/Jakarta`)   | Server          |
| `APP_BASE_URL`                  | Origin HTTPS aplikasi untuk membuat tautan orang tua | **Server only** |

> ⚠️ **JANGAN pernah** menulis nilai secret ke file yang di-commit. Gunakan `.env.local` (sudah ada di `.gitignore`).

---

## 10. Catatan Versi

| Tanggal    | Perubahan                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| 2026-11-14 | Dokumen dibuat. Scaffold proyek awal.                                                                          |
| 2026-11-23 | Scanner menjadi PWA; scan offline disimpan lokal dan disinkronkan idempotent setelah HMAC diverifikasi server. |
| 2026-11-23 | Portal kehadiran orang tua memakai tautan pribadi; token mentah tidak disimpan di database.                     |
| 2026-12-05 | Portal siswa mendapat pengumuman/tugas per kelas, inbox notifikasi koreksi, dan edit kontak wali terbatas. |
