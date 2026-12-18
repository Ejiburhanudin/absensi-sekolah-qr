# Audit kesiapan produksi

## Temuan

| Keparahan | Temuan | Status |
|---|---|---|
| Tinggi | Client service-role sebelumnya memakai URL/key dummy ketika environment kosong, sehingga kegagalan konfigurasi tidak eksplisit. | **Diperbaiki:** helper sekarang melempar error jika variabel wajib kosong dan diberi guard `server-only`. |
| Tinggi | Nama secret server dapat ikut terbawa bila helper QR/service-role kelak diimpor dari client. | **Diperbaiki:** helper service-role dan wrapper QR dibatasi ke server; pencarian `SUPABASE_SERVICE_ROLE_KEY` dan `QR_SIGNING_SECRET` di `.next/static` tidak menemukan kecocokan. |
| Sedang | `/api/scan` hanya membatasi label perangkat yang dapat dipilih pemanggil; `/login` belum memiliki rate limit. | **Diperbaiki sebagian:** ditambahkan limit per alamat sumber pada login/scan serta limit perangkat yang ada. Limit bersifat in-memory per proses dan bukan pengganti rate limiter bersama pada deployment multi-instance. |
| Sedang | Parameter Route Handler QR dan PDF kartu tidak tervalidasi konsisten; input scan dan impor dapat berukuran berlebihan. | **Diperbaiki:** body/query/params eksternal memakai Zod, jumlah/baris/ukuran dibatasi, dan header cron divalidasi Zod. |
| Sedang | Status aktif toggle guru/siswa berasal dari boolean client, bukan keadaan database. | **Diperbaiki:** Server Action membaca status terkini, memvalidasi UUID, lalu menentukan status berikutnya di server. |
| Sedang | Belum ada CSP, X-Frame-Options, dan Referrer-Policy. | **Diperbaiki:** header diterapkan melalui `next.config.ts`; header diverifikasi pada respons production lokal. |
| Sedang | `npm audit --omit=dev` melaporkan 6 kerentanan moderate pada dependency transitif (`minimatch` melalui `shadcn` dan `uuid` melalui `exceljs`). Perbaikan otomatis yang disarankan memakai perubahan versi major. | **Belum diperbaiki:** tidak menjalankan `npm audit fix --force` karena dapat memutakhirkan dependency utama secara breaking. Perlu evaluasi upgrade terarah sebelum rilis. |
| Sedang / release gate | Lima alur E2E belum dijalankan terhadap seed karena environment ini tidak memiliki URL/key Supabase lokal, akun admin/wali, atau seed database yang hidup. | **Belum terverifikasi:** lima tes Playwright disediakan; guard hanya mengizinkan host localhost dan README mendokumentasikan persiapan seed/akun. |
| Sedang / release gate | Skor Lighthouse mobile belum diukur; Lighthouse CLI tidak tersedia dan tidak ditambahkan karena batas dependency hanya mengizinkan `@playwright/test`. | **Belum terverifikasi:** tes Playwright memeriksa label login, alur scanner, dan overflow pada viewport 375/1440, tetapi bukan pengganti skor Lighthouse. Jalankan Lighthouse terpisah sebelum rilis. |

## Verifikasi lokal yang dilakukan

- `npm test`, `npm run lint`, dan `npm run build`.
- Pencarian secret-name di `.next/static`.
- Pemeriksaan header HTTP pada build production lokal.
- Penemuan lima tes E2E melalui Playwright.

Rate limiter saat ini menggunakan memori proses Node. Untuk aplikasi Vercel
multi-instance atau trafik publik, tambahkan proteksi rate limit di edge/WAF
atau store bersama sebelum mengandalkan limit ini sebagai pertahanan brute-force.
Jangan melakukan pengiriman WhatsApp sungguhan selama uji.
