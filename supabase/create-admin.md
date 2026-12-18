# Panduan Membuat User Admin Pertama Manual

Dokumen ini menjelaskan langkah-langkah membuat akun `admin` pertama di Supabase tanpa mengekspos rahasia atau kunci API.

---

## Prasyarat
- Akses ke Supabase Dashboard proyek Anda (https://fujxurhwdweridmuivdb.supabase.co).
- Migrasi database skema `profiles` dan role enum `app_role` sudah dieksekusi di SQL Editor.

---

## Langkah 1: Buat User di Supabase Auth

1. Buka **Supabase Dashboard** proyek Anda.
2. Masuk ke menu **Authentication** > **Users**.
3. Klik tombol **Add User** (atau **Invite User**).
4. Pilih opsi **Create User**.
5. Masukkan data:
   - **Email**: contoh `ejiburhanudin09@gmail.com`
   - **Password**: tentukan kata sandi yang kuat
   - **Auto Confirm User?**: Centang / Aktifkan agar email langsung terverifikasi tanpa konfirmasi email.
6. Klik **Create User**.
7. Salin (copy) **User UID** dari user yang baru saja dibuat (berupa format UUID, contoh: `64051c3c-ce60-417a-87f5-50cf68c23b7f`).

---

## Langkah 2: Tambahkan Profil Admin ke Tabel `profiles`

1. Masuk ke menu **SQL Editor** di Supabase Dashboard.
2. Klik **New query**.
3. Jalankan perintah SQL berikut (ganti `<USER_UID_DARI_LANGKAH_1>` dengan UUID yang Anda salin):

```sql
INSERT INTO public.profiles (id, role, full_name, phone, active)
VALUES (
  '64051c3c-ce60-417a-87f5-50cf68c23b7f',
  'admin',
  'Administrator Utama',
  '6281234567890',
  TRUE
)
ON CONFLICT (id) DO UPDATE SET
  role = 'admin',
  active = TRUE;
```

4. Klik **Run**.

---

## Langkah 3: Verifikasi

Jalankan query pemeriksaan di SQL Editor:

```sql
SELECT u.id, u.email, p.role, p.full_name, p.active
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
WHERE p.role = 'admin';
```

Jika data muncul dengan role `admin` dan status `active = true`, user admin siap digunakan untuk login di aplikasi melalui rute `/login`.
