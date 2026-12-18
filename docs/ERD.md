# ERD Sistem Absensi Sekolah QR

Dokumen ini menggambarkan skema aplikasi berdasarkan seluruh migration di
`supabase/migrations/`. Tabel `auth.users` adalah tabel bawaan Supabase Auth,
bukan tabel yang dikelola aplikasi.

## Diagram

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK
    }

    PROFILES {
        uuid id PK, FK
        app_role role
        text full_name
        text phone
        boolean active
        timestamptz created_at
        timestamptz updated_at
    }

    ACADEMIC_YEARS {
        uuid id PK
        text name
        date start_date
        date end_date
        boolean is_active UK
        timestamptz created_at
        timestamptz updated_at
    }

    CLASSES {
        uuid id PK
        text name
        int grade
        uuid academic_year_id FK
        uuid homeroom_teacher_id FK
        timestamptz created_at
        timestamptz updated_at
    }

    STUDENTS {
        uuid id PK
        text nis UK
        text nisn
        text full_name
        text gender
        uuid class_id FK
        uuid auth_user_id FK, UK
        text parent_name
        text parent_phone
        boolean wa_opt_in
        boolean active
        int qr_version
        timestamptz created_at
        timestamptz updated_at
    }

    ATTENDANCE_SETTINGS {
        boolean id PK
        time clock_in_start
        time late_after
        time clock_in_end
        time clock_out_start
        int_array school_days
        boolean notify_on_check_in
        boolean notify_on_check_out
        boolean notify_on_absent
        text school_name
        text principal_name
        text template_check_in
        text template_late
        text template_check_out
        text template_absent
        text template_parent_portal
        timestamptz created_at
        timestamptz updated_at
    }

    ATTENDANCE {
        uuid id PK
        uuid student_id FK
        date date
        timestamptz check_in_at
        timestamptz check_out_at
        attendance_status status
        attendance_source source
        uuid recorded_by FK
        text note
        timestamptz created_at
        timestamptz updated_at
    }

    ATTENDANCE_CORRECTION_REQUESTS {
        uuid id PK
        uuid attendance_id FK
        date attendance_date
        attendance_status original_status
        attendance_status requested_status
        text reason
        text status
        text admin_response
        uuid reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
    }

    CLASS_SCHEDULES {
        uuid id PK
        uuid class_id FK
        smallint day_of_week
        smallint lesson_number
        time start_time
        time end_time
        text subject_name
        text teacher_name
        text room
        timestamptz created_at
        timestamptz updated_at
    }

    SCHOOL_ANNOUNCEMENTS {
        uuid id PK
        text title
        text body
        text kind
        uuid target_class_id FK
        date due_date
        boolean published
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    STUDENT_NOTIFICATIONS {
        uuid id PK
        uuid student_id FK
        uuid correction_request_id FK, UK
        date attendance_date
        text title
        text body
        timestamptz read_at
        timestamptz created_at
    }

    SCAN_LOGS {
        uuid id PK
        uuid student_id FK
        text raw_payload_hash
        scan_result result
        timestamptz scanned_at
        text device_label
        boolean is_offline
        timestamptz client_timestamp
        uuid idempotency_key UK
        boolean is_suspicious
    }

    NOTIFICATION_QUEUE {
        uuid id PK
        uuid student_id FK
        notification_type type
        text message
        notification_status status
        int attempts
        text last_error
        timestamptz created_at
        timestamptz sent_at
    }

    PARENT_ACCESS_TOKENS {
        uuid id PK
        uuid student_id FK
        text token_hash UK
        timestamptz created_at
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz last_used_at
    }

    HOLIDAYS {
        date date PK
        text name
        timestamptz created_at
    }

    AUDIT_LOGS {
        uuid id PK
        timestamptz occurred_at
        uuid actor_id
        app_role actor_role
        text action
        text table_name
        text record_id
        jsonb old_data
        jsonb new_data
        text request_source
    }

    AUTH_USERS ||--o| PROFILES : profil_staf
    AUTH_USERS ||--o| STUDENTS : akun_siswa
    ACADEMIC_YEARS ||--o{ CLASSES : memiliki
    PROFILES o|--o{ CLASSES : wali_kelas
    CLASSES ||--o{ STUDENTS : menampung
    STUDENTS ||--o{ ATTENDANCE : memiliki
    PROFILES o|--o{ ATTENDANCE : mencatat
    ATTENDANCE ||--o{ ATTENDANCE_CORRECTION_REQUESTS : dikoreksi
    PROFILES o|--o{ ATTENDANCE_CORRECTION_REQUESTS : meninjau
    CLASSES ||--o{ CLASS_SCHEDULES : memiliki
    CLASSES o|--o{ SCHOOL_ANNOUNCEMENTS : target_kelas
    PROFILES o|--o{ SCHOOL_ANNOUNCEMENTS : membuat
    STUDENTS ||--o{ STUDENT_NOTIFICATIONS : menerima
    ATTENDANCE_CORRECTION_REQUESTS ||--o| STUDENT_NOTIFICATIONS : menghasilkan
    STUDENTS o|--o{ SCAN_LOGS : dipindai
    STUDENTS ||--o{ NOTIFICATION_QUEUE : antrean_notifikasi
    STUDENTS ||--o{ PARENT_ACCESS_TOKENS : tautan_wali
```

## Keterangan relasi dan aturan

- `PROFILES.id` terhubung satu-ke-satu dengan `auth.users.id`. Profil menyimpan
  peran staf (`admin`, `guru`, `wali_kelas`) dan `siswa` yang ditambahkan pada
  enum melalui migration.
- `STUDENTS.auth_user_id` opsional dan unik: satu akun siswa hanya terhubung ke
  satu data siswa. Akun siswa tidak memakai baris `PROFILES`; identitasnya
  berasal dari `auth.users` dan relasi ini.
- Satu tahun ajaran memiliki banyak kelas. Setiap kelas memiliki wali kelas
  opsional melalui `homeroom_teacher_id`.
- Satu kelas memiliki banyak siswa dan jadwal; jadwal tidak mempunyai FK ke
  profil guru karena `teacher_name` adalah teks.
- Setiap siswa dapat memiliki banyak catatan absensi, tetapi hanya satu per
  tanggal melalui constraint `UNIQUE (student_id, date)`.
- `academic_years.is_active` hanya boleh TRUE pada satu baris. Kolom tersebut
  memakai unique partial index, bukan constraint unik biasa.
- `students.nis`, `students.auth_user_id`, `parent_access_tokens.token_hash`,
  dan `student_notifications.correction_request_id` unik. Unique parsial juga
  dipakai untuk `scan_logs.idempotency_key` (hanya nilai non-NULL) dan satu
  permintaan koreksi pending per catatan absensi.
- Permintaan koreksi mengacu pada catatan absensi. Hanya satu permintaan
  berstatus `pending` diperbolehkan untuk tiap catatan pada satu waktu. Setelah
  keputusan, trigger menghasilkan maksimal satu `student_notifications` per
  permintaan.
- Pengumuman dapat ditujukan untuk seluruh sekolah (`target_class_id` NULL)
  atau satu kelas. `created_by` mengacu pada profil pembuat.
- `scan_logs` menyimpan hash payload, bukan payload QR mentah. `student_id`
  menjadi NULL jika siswa dihapus; `idempotency_key` unik hanya saat nilainya
  tidak NULL.
- `notification_queue` terhubung ke siswa, bukan langsung ke `attendance`.
  Pengiriman WA memproses baris queue secara terpisah.
- `attendance_settings` merupakan tabel singleton: kolom `id` selalu TRUE.
  `holidays` berdiri sendiri dan memakai tanggal sebagai primary key.
- `audit_logs.actor_id` dan `record_id` memang tidak mempunyai FK. Log
  menyimpan snapshot lama/baru dan tetap dapat mempertahankan riwayat setelah
  record sumber dihapus.
- Foto kartu tersimpan sebagai file JPEG pada bucket privat Supabase Storage
  `student-card-photos`, dengan object path `{student_id}/card-photo.jpg`.
  Hubungan foto ke siswa bersifat konvensi path Storage, bukan FK relasional
  pada tabel aplikasi.

## Enum dan nilai terbatas

| Tipe | Nilai |
| --- | --- |
| `app_role` | `admin`, `guru`, `wali_kelas`, `siswa` |
| `attendance_status` | `hadir`, `terlambat`, `izin`, `sakit`, `alpa` |
| `attendance_source` | `qr`, `manual` |
| `scan_result` | `ok`, `duplicate`, `invalid_signature`, `unknown_student`, `outside_hours` |
| `notification_type` | `check_in`, `check_out`, `absent`, `parent_portal` |
| `notification_status` | `pending`, `sent`, `failed` |
| `attendance_correction_requests.status` | `pending`, `approved`, `rejected` |
| `school_announcements.kind` | `announcement`, `task` |

## Sumber skema

ERD ini disusun dari migration berurutan pada `supabase/migrations/`,
termasuk skema awal, metadata scan offline, audit log, portal orang tua,
akun siswa, koreksi absensi, jadwal kelas, ekstensi portal siswa, dan bucket
foto kartu. Tabel Auth dan Storage adalah bagian dari Supabase, bukan migration
tabel aplikasi biasa.
