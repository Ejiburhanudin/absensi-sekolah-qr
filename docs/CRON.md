# Jadwal job notifikasi dan alpa

Kedua endpoint hanya menerima `GET` dengan header `Authorization: Bearer <CRON_SECRET>`.
Atur `CRON_SECRET` pada lingkungan deploy. Selama pengembangan, set `WA_MOCK=true`;
mode ini hanya mencatat pesan ke log. Pengiriman sungguhan hanya aktif di production
ketika `WA_MOCK=false` dinyatakan secara eksplisit dan `WA_API_URL` serta
`WA_API_TOKEN` disediakan sebagai environment variables.

## Meta WhatsApp Cloud API

Adapter mengirim pesan melalui endpoint Messages API dalam bentuk template.
Pesan absensi biasanya dimulai oleh sekolah dan dapat dikirim di luar customer
service window 24 jam; Meta mengharuskan template berstatus `APPROVED` untuk
kondisi tersebut. Buat template kategori **Utility** di WhatsApp Manager dengan
teks tubuh berbahasa Indonesia yang menggunakan satu parameter posisional,
misalnya:

```text
Informasi absensi sekolah: {{1}} Terima kasih.
```

Setel environment variables berikut di server production:

- `WA_API_URL`: endpoint lengkap, format
  `https://graph.facebook.com/v<VERSI>/<PHONE_NUMBER_ID>/messages`.
- `WA_API_TOKEN`: access token server dengan izin `whatsapp_business_messaging`.
- `WA_TEMPLATE_NAME`: nama template Utility yang sudah berstatus `APPROVED`.
- `WA_TEMPLATE_LANGUAGE`: kode bahasa template, misalnya `id` (opsional; default `id`).
- `WA_MOCK`: harus bernilai `false` secara eksplisit.

Nomor `to` dikirim dalam format internasional dengan awalan `+62`. Pesan yang
ada di antrean dipakai sebagai nilai parameter `{{1}}`. Penerima harus sudah
memberi opt-in WhatsApp; pengujian hanya boleh memakai nomor yang memang
mengizinkan pesan dan template yang disetujui Meta.

Jangan masukkan nilai token ke source code, dokumentasi, atau chat. Simpan
sebagai environment variable di platform deploy. Di development, pertahankan
`WA_MOCK=true`; tombol tes hanya menulis ke log dan antarmuka akan menyebut
bahwa pesan tidak dikirim sungguhan.

## Vercel Cron

Jadwal sudah disediakan di `vercel.json`. Deploy aplikasi untuk mengaktifkannya.
Jadwal Cron Vercel memakai UTC. Job notifikasi berjalan tiap 5 menit; job alpa berjalan tiap 15 menit pada
rentang jam sekolah WIB hari kerja. Sesuaikan rentangnya dengan jam sekolah.
Pastikan plan Vercel mendukung frekuensi tersebut.

```json
{
  "crons": [
    { "path": "/api/cron/process-notifications", "schedule": "*/5 * * * *" },
    { "path": "/api/cron/process-absences", "schedule": "*/15 0-5 * * 1-5" }
  ]
}
```

Tambahkan `CRON_SECRET` di pengaturan environment Vercel. Vercel mengirimkannya
sebagai bearer token ke endpoint Cron. Job alpa memeriksa `clock_in_end` sendiri,
jadi pemanggilan sebelum waktu itu tidak membuat catatan. Endpoint ini idempoten
untuk pemanggilan berulang.

## Supabase `pg_cron`

Aktifkan extension `pg_cron`, `pg_net`, dan Vault pada proyek Supabase. Simpan
base URL aplikasi dan secret cron di Vault dengan nama `app_base_url` dan
`cron_secret`; jangan menaruh nilainya langsung ke SQL atau repository.

Contoh job pemrosesan antrean tiap lima menit:

```sql
select cron.schedule(
  'process-whatsapp-notifications',
  '*/5 * * * *',
  $$
    select net.http_get(
      url := (
        select decrypted_secret || '/api/cron/process-notifications'
        from vault.decrypted_secrets
        where name = 'app_base_url'
      ),
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'cron_secret'
        )
      )
    );
  $$
);
```

Jadwalkan job kedua dengan pola yang sama dan nama berbeda, ganti path menjadi
`/api/cron/process-absences`, serta atur rentang jam agar job berjalan setelah
`clock_in_end` di zona waktu sekolah. Kedua endpoint menghitung tanggal dan jam
sendiri di server dengan zona `Asia/Jakarta`.

Batasi akses SQL Vault dan log Cron kepada administrator. Pastikan environment
`WA_MOCK=true` sebelum menguji job di lingkungan pengembangan.
