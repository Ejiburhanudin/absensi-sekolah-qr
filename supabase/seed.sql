-- =============================================================
-- Seed Data for Absensi Sekolah QR
-- Dummy data: 1 academic year, 3 classes, 30 students,
-- default attendance settings.
--
-- NOTE: This seed does NOT create auth.users or profiles.
-- Profiles must be created through Supabase Auth signup.
-- The homeroom_teacher_id references are left NULL here.
-- =============================================================

-- -----------------------------------------------
-- 1. Attendance Settings (singleton default)
-- -----------------------------------------------
INSERT INTO public.attendance_settings (id, clock_in_start, late_after, clock_in_end, clock_out_start, school_days)
VALUES (
  TRUE,
  '06:30'::TIME,
  '07:00'::TIME,
  '09:00'::TIME,
  '14:00'::TIME,
  '{1,2,3,4,5}'  -- Monday to Friday
)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------
-- 2. Academic Year
-- -----------------------------------------------
INSERT INTO public.academic_years (id, name, start_date, end_date, is_active)
VALUES (
  'a0000000-0000-0000-0000-000000000001',
  '2026/2027 Ganjil',
  '2026-07-13',
  '2026-12-19',
  TRUE
);

-- -----------------------------------------------
-- 3. Classes (3 kelas)
-- -----------------------------------------------
INSERT INTO public.classes (id, name, grade, academic_year_id) VALUES
  ('c0000000-0000-0000-0000-000000000001', '7A', 7, 'a0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002', '8A', 8, 'a0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000003', '9A', 9, 'a0000000-0000-0000-0000-000000000001');

-- -----------------------------------------------
-- 4. Students (30 siswa, 10 per kelas)
-- -----------------------------------------------

-- Kelas 7A
INSERT INTO public.students (nis, nisn, full_name, gender, class_id, parent_name, parent_phone) VALUES
  ('7A001', '0012345001', 'Andi Pratama',     'L', 'c0000000-0000-0000-0000-000000000001', 'Budi Pratama',     '6281200000001'),
  ('7A002', '0012345002', 'Siti Nurhaliza',   'P', 'c0000000-0000-0000-0000-000000000001', 'Ahmad Nurhaliza',  '6281200000002'),
  ('7A003', '0012345003', 'Rizki Ramadhan',   'L', 'c0000000-0000-0000-0000-000000000001', 'Dedi Ramadhan',    '6281200000003'),
  ('7A004', '0012345004', 'Dewi Lestari',     'P', 'c0000000-0000-0000-0000-000000000001', 'Agus Lestari',     '6281200000004'),
  ('7A005', '0012345005', 'Fajar Setiawan',   'L', 'c0000000-0000-0000-0000-000000000001', 'Hendra Setiawan',  '6281200000005'),
  ('7A006', '0012345006', 'Putri Amelia',     'P', 'c0000000-0000-0000-0000-000000000001', 'Bambang Amelia',   '6281200000006'),
  ('7A007', '0012345007', 'Muhammad Fauzi',   'L', 'c0000000-0000-0000-0000-000000000001', 'Slamet Fauzi',     '6281200000007'),
  ('7A008', '0012345008', 'Ayu Wulandari',    'P', 'c0000000-0000-0000-0000-000000000001', 'Eko Wulandari',    '6281200000008'),
  ('7A009', '0012345009', 'Dimas Saputra',    'L', 'c0000000-0000-0000-0000-000000000001', 'Joko Saputra',     '6281200000009'),
  ('7A010', '0012345010', 'Nabila Zahra',     'P', 'c0000000-0000-0000-0000-000000000001', 'Wahyu Zahra',      '6281200000010');

-- Kelas 8A
INSERT INTO public.students (nis, nisn, full_name, gender, class_id, parent_name, parent_phone) VALUES
  ('8A001', '0012345011', 'Bima Ardianto',    'L', 'c0000000-0000-0000-0000-000000000002', 'Teguh Ardianto',   '6281200000011'),
  ('8A002', '0012345012', 'Citra Maharani',   'P', 'c0000000-0000-0000-0000-000000000002', 'Surya Maharani',   '6281200000012'),
  ('8A003', '0012345013', 'Daffa Pratama',    'L', 'c0000000-0000-0000-0000-000000000002', 'Rudi Pratama',     '6281200000013'),
  ('8A004', '0012345014', 'Eka Safitri',      'P', 'c0000000-0000-0000-0000-000000000002', 'Yanto Safitri',    '6281200000014'),
  ('8A005', '0012345015', 'Galih Permana',    'L', 'c0000000-0000-0000-0000-000000000002', 'Wawan Permana',    '6281200000015'),
  ('8A006', '0012345016', 'Hana Puspita',     'P', 'c0000000-0000-0000-0000-000000000002', 'Ari Puspita',      '6281200000016'),
  ('8A007', '0012345017', 'Ilham Hidayat',    'L', 'c0000000-0000-0000-0000-000000000002', 'Tono Hidayat',     '6281200000017'),
  ('8A008', '0012345018', 'Jasmine Putri',    'P', 'c0000000-0000-0000-0000-000000000002', 'Deni Putri',       '6281200000018'),
  ('8A009', '0012345019', 'Kevin Adrianto',   'L', 'c0000000-0000-0000-0000-000000000002', 'Sigit Adrianto',   '6281200000019'),
  ('8A010', '0012345020', 'Laras Setianing',  'P', 'c0000000-0000-0000-0000-000000000002', 'Ponco Setianing',  '6281200000020');

-- Kelas 9A
INSERT INTO public.students (nis, nisn, full_name, gender, class_id, parent_name, parent_phone) VALUES
  ('9A001', '0012345021', 'Maulana Akbar',    'L', 'c0000000-0000-0000-0000-000000000003', 'Sugi Akbar',       '6281200000021'),
  ('9A002', '0012345022', 'Nadia Fitriani',   'P', 'c0000000-0000-0000-0000-000000000003', 'Didik Fitriani',   '6281200000022'),
  ('9A003', '0012345023', 'Oscar Firmansyah', 'L', 'c0000000-0000-0000-0000-000000000003', 'Lukman Firmansyah','6281200000023'),
  ('9A004', '0012345024', 'Prita Handayani',  'P', 'c0000000-0000-0000-0000-000000000003', 'Tomo Handayani',   '6281200000024'),
  ('9A005', '0012345025', 'Raka Aditya',      'L', 'c0000000-0000-0000-0000-000000000003', 'Tanto Aditya',     '6281200000025'),
  ('9A006', '0012345026', 'Salma Azzahra',    'P', 'c0000000-0000-0000-0000-000000000003', 'Umar Azzahra',     '6281200000026'),
  ('9A007', '0012345027', 'Taufik Hidayat',   'L', 'c0000000-0000-0000-0000-000000000003', 'Yusuf Hidayat',    '6281200000027'),
  ('9A008', '0012345028', 'Umi Kulsum',       'P', 'c0000000-0000-0000-0000-000000000003', 'Amir Kulsum',      '6281200000028'),
  ('9A009', '0012345029', 'Vino Mahendra',    'L', 'c0000000-0000-0000-0000-000000000003', 'Benny Mahendra',   '6281200000029'),
  ('9A010', '0012345030', 'Winda Sari',       'P', 'c0000000-0000-0000-0000-000000000003', 'Cahyo Sari',       '6281200000030');
