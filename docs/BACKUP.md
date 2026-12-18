# Backup dan pemulihan Supabase

Backup adalah prosedur operasional sekolah; uji pemulihan di proyek nonproduksi
secara berkala. Jangan simpan database URL, password, dump berisi data siswa,
atau service role key di repository.

## Metode backup

1. **Backup terkelola:** gunakan backup otomatis/PITR dari Supabase Dashboard
   sesuai paket proyek. Catat retention dan waktu terakhir yang tersedia.
2. **Dump manual:** dari perangkat admin yang dipercaya, gunakan connection
   string database Supabase yang disimpan di environment `SUPABASE_DB_URL`.
   Jangan menaruh URL tersebut di argumen yang tersimpan di shell history.

Contoh PowerShell dengan `pg_dump` PostgreSQL:

```powershell
$env:SUPABASE_DB_URL = Read-Host "Masukkan connection string database"
$backupPath = "absensi-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
pg_dump --format=custom --no-owner --no-acl --file=$backupPath $env:SUPABASE_DB_URL
Remove-Item Env:SUPABASE_DB_URL
```

Simpan hasil di media terenkripsi dengan akses terbatas, retention sesuai
kebijakan sekolah, dan salinan terpisah dari akun Supabase. Catat tanggal,
ukuran, operator, serta hasil verifikasi checksum. Jangan mengunggah dump ke
penyimpanan publik.

Dump database tidak mencakup berkas objek Supabase Storage. Jika proyek
menggunakan Storage, backup objek secara terpisah. Backup database juga tidak
menggantikan backup konfigurasi deployment dan rotasi secret.

## Pemulihan database

1. Buat proyek/instance **nonproduksi** yang kosong dan pastikan versi PostgreSQL
   kompatibel. Jangan memulihkan langsung ke production.
2. Unduh backup dari media terenkripsi dan verifikasi checksum serta izin akses.
3. Gunakan connection string database target melalui environment sementara.
   `pg_restore --clean` menghapus objek yang sudah ada, jadi hanya gunakan pada
   database pemulihan kosong yang benar.

```powershell
$env:SUPABASE_DB_URL = Read-Host "Masukkan connection string target nonproduksi"
pg_restore --clean --if-exists --no-owner --no-acl --single-transaction `
  --dbname=$env:SUPABASE_DB_URL .\absensi-YYYYMMDD-HHMMSS.dump
Remove-Item Env:SUPABASE_DB_URL
```

4. Jika restore database dilakukan ke proyek Supabase baru, tinjau konfigurasi
   Auth, URL redirect, RLS, extension, trigger, dan secrets melalui Dashboard.
   Jangan mengasumsikan password Auth atau credential gateway dapat dipulihkan
   dari dump aplikasi biasa.
5. Jika memakai Storage, pulihkan objek secara terpisah dan verifikasi path serta
   policy akses.
6. Validasi jumlah siswa/kelas, tahun ajaran, pengaturan, hari libur, dan sampel
   absensi/scan log/notification queue. Uji login tiap role dan pembatasan RLS.
7. Catat durasi, hasil, perbedaan data, dan tindakan tindak lanjut. Hapus backup
   sementara secara aman setelah verifikasi dan sesuai kebijakan retention.

Untuk pemulihan production, ikuti prosedur resmi Supabase dan persetujuan
administrator sekolah. Jangan menjalankan `pg_restore --clean`, reset database,
atau migration remote tanpa persetujuan dan rencana rollback.
