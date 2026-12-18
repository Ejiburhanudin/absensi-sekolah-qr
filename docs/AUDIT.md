# Jejak audit

Migration `20261123230000_add_audit_logs.sql` mencatat `INSERT`, `UPDATE`, dan
`DELETE` pada `students`, `attendance`, `attendance_settings`, `classes`,
`profiles`, dan `parent_access_tokens`. Trigger menyimpan snapshot sebelum dan
sesudah perubahan dalam satu transaksi dengan data sumber. Jika penulisan audit
gagal, perubahan sumber juga dibatalkan.

`parent_phone` disamarkan menjadi empat digit terakhir dan `token_hash` dihapus
dari snapshot. Tabel hanya dapat dibaca admin melalui RLS; perubahan dan
penghapusan ditolak. Riwayat perubahan absensi untuk wali kelas diberikan
melalui `get_attendance_audit_history`, yang membatasi hasil ke kelas binaan.
Tabel audit tidak memiliki foreign key ke pelaku agar riwayat tetap utuh setelah
akun dihapus.

## Retensi yang disarankan

Simpan audit operasional selama sedikitnya dua tahun, atau lebih lama jika
kebijakan sekolah dan kewajiban hukum mengharuskannya. Batasi akses arsip,
enkripsi media penyimpanan, dan uji pemulihan secara berkala. Arsip yang sudah
dibuat sebaiknya dipindahkan ke penyimpanan jangka panjang dengan kontrol akses
setara dengan basis data.

Ekspor data yang lebih lama dari dua tahun dari `psql` ke berkas CSV lokal:

```sql
\copy (
  SELECT id, occurred_at, actor_id, actor_role, action, table_name, record_id,
         old_data, new_data, request_source
  FROM public.audit_logs
  WHERE occurred_at < now() - interval '2 years'
  ORDER BY occurred_at, id
) TO 'audit_logs_older_than_2_years.csv' WITH (FORMAT CSV, HEADER TRUE);
```

Jalankan secara manual setelah memastikan ruang penyimpanan aman. Verifikasi
jumlah baris dan arsip sebelum menghapus sumber atau memindahkannya. Migration
saat ini sengaja menolak `DELETE`, termasuk untuk admin; penghapusan data
terarsip memerlukan perubahan kebijakan dan persetujuan terpisah. Query di atas
hanya mengekspor dan tidak menghapus data.

## Verifikasi performa

Trigger berjalan sinkron pada transaksi perubahan. Ukur endpoint scan sebelum
dan sesudah menerapkan migration pada database lokal yang sama, dengan seed,
mesin, dan jumlah pengulangan yang sama. Catat setidaknya median dan p95 dari
100 permintaan `POST /api/scan` valid, lalu bandingkan p95:

```powershell
$bodies = ConvertFrom-Json -InputObject $env:SCAN_TEST_BODIES
if ($bodies.Count -ne 100) { throw 'SCAN_TEST_BODIES harus berisi 100 request.' }
$samples = 1..100 | ForEach-Object {
  $body = $bodies[$_ - 1]
  $watch = [System.Diagnostics.Stopwatch]::StartNew()
  Invoke-WebRequest -Method Post -Uri 'http://localhost:3000/api/scan' `
    -ContentType 'application/json' `
    -Body (ConvertTo-Json -InputObject $body -Depth 10 -Compress) | Out-Null
  $watch.Stop()
  $watch.Elapsed.TotalMilliseconds
}
$sorted = $samples | Sort-Object
[pscustomobject]@{
  MedianMs = $sorted[49]
  P95Ms = $sorted[94]
}
```

Siapkan `$bodies` sebagai array 100 request dengan QR valid dari 100 fixture
siswa disposable yang masing-masing belum memiliki attendance pada tanggal
pengujian. Payload duplicate tidak mengukur overhead trigger attendance.
Pulihkan/reset fixture yang sama sebelum pengukuran baseline dan sesudah
migration; ukur juga cold-start terpisah bila relevan. Gunakan fixture lokal
dengan `WA_MOCK=true`; jangan arahkan pengujian ke Supabase produksi. Kriteria
yang diminta adalah kenaikan p95 kurang dari 50 ms.

Pengukuran before/after belum tersedia: pada saat perubahan dibuat, tidak ada
Supabase/PostgreSQL lokal, CLI, atau kredensial pengujian di lingkungan kerja.
Jangan menyimpulkan dampak latensi dari hasil build; isi hasil pengukuran setelah
menjalankan prosedur di atas pada database lokal.

## Tes integrasi lokal

`npm run test:audit` mengubah sementara data fixture, memverifikasi audit untuk
status absensi, nomor WA orang tua, dan pengaturan jam, kemudian mencoba
`UPDATE`/`DELETE` pada log sebagai admin. Tes hanya menerima URL Supabase lokal
dan memerlukan `TEST_AUDIT_DISPOSABLE_FIXTURE=true`. Siapkan token admin valid
dan ID siswa serta absensi disposable melalui environment:

```text
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
TEST_ADMIN_ACCESS_TOKEN=...
TEST_AUDIT_STUDENT_ID=...
TEST_AUDIT_ATTENDANCE_ID=...
TEST_AUDIT_PARENT_TOKEN_ID=...
TEST_AUDIT_DISPOSABLE_FIXTURE=true
```

Tes memulihkan nilai sumber yang diubah. Log hasil ujinya tetap ada agar dapat
diperiksa; gunakan data sintetis yang memang disediakan untuk pengujian.
