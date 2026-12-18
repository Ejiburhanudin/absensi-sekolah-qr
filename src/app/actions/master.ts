"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  importedClassLookupKey,
  inferImportedClassGrade,
  normalizeImportedClassName,
} from "@/lib/students/csv-import";
import {
  classSchema,
  teacherSchema,
  studentSchema,
  bulkPromoteSchema,
  normalizePhone,
  studentImportRowsSchema,
} from "@/types/master";

export interface ServerResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

// ==========================================
// KELAS CRUD
// ==========================================

export async function saveClassAction(
  formData: FormData,
): Promise<ServerResponse> {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const rawData = {
    id: formData.get("id") ? String(formData.get("id")) : undefined,
    name: formData.get("name"),
    grade: formData.get("grade"),
    academic_year_id: formData.get("academic_year_id"),
    homeroom_teacher_id: formData.get("homeroom_teacher_id") || null,
  };

  const parsed = classSchema.safeParse(rawData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Data kelas tidak valid",
    };
  }

  const { id, name, grade, academic_year_id, homeroom_teacher_id } = parsed.data;

  if (homeroom_teacher_id) {
    const { data: homeroomTeacher, error: teacherError } = await supabase
      .from("profiles")
      .select("role, active")
      .eq("id", homeroom_teacher_id)
      .maybeSingle();
    if (teacherError) {
      return {
        success: false,
        error: "Gagal memeriksa akun wali kelas: " + teacherError.message,
      };
    }
    if (
      !homeroomTeacher ||
      !["wali_kelas", "guru"].includes(homeroomTeacher.role) ||
      !homeroomTeacher.active
    ) {
      return {
        success: false,
        error: "Pilih akun guru atau wali kelas yang aktif.",
      };
    }
  }

  if (id) {
    const { error } = await supabase
      .from("classes")
      .update({
        name,
        grade,
        academic_year_id,
        homeroom_teacher_id: homeroom_teacher_id || null,
      })
      .eq("id", id);

    if (error) {
      return { success: false, error: "Gagal memperbarui kelas: " + error.message };
    }
  } else {
    const { error } = await supabase.from("classes").insert({
      name,
      grade,
      academic_year_id,
      homeroom_teacher_id: homeroom_teacher_id || null,
    });

    if (error) {
      return { success: false, error: "Gagal menambahkan kelas: " + error.message };
    }
  }

  revalidatePath("/kelas");
  revalidatePath("/kelas-saya");
  revalidatePath("/jadwal");
  revalidatePath("/dashboard");
  revalidatePath("/absensi-manual");
  revalidatePath("/laporan");
  revalidatePath("/scanner");
  return { success: true, message: "Data kelas berhasil disimpan" };
}

export async function deleteClassAction(id: string): Promise<ServerResponse> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) {
    return { success: false, error: "ID kelas tidak valid." };
  }
  const supabase = await createClient();

  const { error } = await supabase
    .from("classes")
    .delete()
    .eq("id", parsedId.data);
  if (error) {
    return { success: false, error: "Gagal menghapus kelas: " + error.message };
  }

  revalidatePath("/kelas");
  return { success: true, message: "Kelas berhasil dihapus" };
}

// ==========================================
// GURU & WALI KELAS CRUD (Supabase Admin API)
// ==========================================

export async function createTeacherAction(
  formData: FormData,
): Promise<ServerResponse<{ tempPassword?: string }>> {
  await requireRole(["admin"]);
  const adminClient = createAdminClient();

  const rawData = {
    email: formData.get("email"),
    full_name: formData.get("full_name"),
    role: formData.get("role"),
    phone: formData.get("phone") || undefined,
  };

  const parsed = teacherSchema.safeParse(rawData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Data guru tidak valid",
    };
  }

  const { email, full_name, role, phone } = parsed.data;

  const tempPassword = randomBytes(18).toString("base64url");

  // Buat user di Supabase Auth via Admin API
  const { data: userData, error: userError } =
    await adminClient.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name },
    });

  if (userError || !userData.user) {
    return {
      success: false,
      error: "Gagal membuat akun: " + (userError?.message || "Kesalahan tidak diketahui"),
    };
  }

  // Masukkan/perbarui data di tabel profiles
  const { error: profileError } = await adminClient.from("profiles").upsert({
    id: userData.user.id,
    full_name,
    role,
    phone: phone || null,
    active: true,
  });

  if (profileError) {
    return {
      success: false,
      error: "Akun auth dibuat tapi gagal menyimpan profil: " + profileError.message,
    };
  }

  revalidatePath("/guru");
  return {
    success: true,
    message: "Akun guru berhasil dibuat!",
    data: { tempPassword },
  };
}

export async function resetTeacherPasswordAction(
  teacherId: string,
): Promise<ServerResponse<{ email: string; fullName: string; tempPassword: string }>> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(teacherId);
  if (!parsedId.success) {
    return { success: false, error: "ID akun guru tidak valid." };
  }

  const adminClient = createAdminClient();
  const { data: teacher, error: teacherError } = await adminClient
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (teacherError) {
    console.error("Could not look up teacher account for password reset", {
      code: teacherError.code,
    });
    return { success: false, error: "Gagal memeriksa akun guru." };
  }
  if (!teacher || !["guru", "wali_kelas"].includes(teacher.role)) {
    return {
      success: false,
      error: "Akun guru atau wali kelas tidak ditemukan.",
    };
  }

  const { data: authData, error: authError } =
    await adminClient.auth.admin.getUserById(teacher.id);
  if (authError || !authData.user?.email) {
    console.error("Could not retrieve teacher login email for password reset", {
      code: authError?.code,
    });
    return {
      success: false,
      error: "Gagal membaca email login akun guru.",
    };
  }

  const tempPassword = randomBytes(18).toString("base64url");
  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    teacher.id,
    { password: tempPassword },
  );
  if (updateError) {
    console.error("Could not reset teacher password", {
      code: updateError.code,
    });
    return { success: false, error: "Gagal mereset sandi akun guru." };
  }

  revalidatePath("/guru");
  return {
    success: true,
    message: "Sandi akun guru berhasil direset.",
    data: {
      email: authData.user.email,
      fullName: teacher.full_name,
      tempPassword,
    },
  };
}

export async function toggleTeacherActiveAction(
  id: string,
): Promise<ServerResponse<{ active: boolean }>> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) {
    return { success: false, error: "ID guru tidak valid." };
  }
  const supabase = await createClient();

  const { data: teacher, error: readError } = await supabase
    .from("profiles")
    .select("active")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) {
    return { success: false, error: "Gagal membaca status akun guru." };
  }
  if (!teacher) {
    return { success: false, error: "Akun guru tidak ditemukan." };
  }
  const active = !teacher.active;
  const { error } = await supabase
    .from("profiles")
    .update({ active })
    .eq("id", parsedId.data);

  if (error) {
    return { success: false, error: "Gagal mengubah status: " + error.message };
  }

  revalidatePath("/guru");
  return {
    success: true,
    message: "Status akun berhasil diperbarui",
    data: { active },
  };
}

// ==========================================
// SISWA CRUD
// ==========================================

export async function saveStudentAction(
  formData: FormData,
): Promise<ServerResponse> {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const rawData = {
    id: formData.get("id") ? String(formData.get("id")) : undefined,
    nis: formData.get("nis"),
    nisn: formData.get("nisn") || null,
    full_name: formData.get("full_name"),
    gender: formData.get("gender"),
    class_id: formData.get("class_id"),
    parent_name: formData.get("parent_name") || null,
    parent_phone: formData.get("parent_phone"),
    wa_opt_in: formData.get("wa_opt_in") === "true",
    active: formData.get("active") !== "false",
  };

  const parsed = studentSchema.safeParse(rawData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Data siswa tidak valid",
    };
  }

  const { id, nis, nisn, full_name, gender, class_id, parent_name, parent_phone, wa_opt_in, active } =
    parsed.data;

  // Cek keunikan NIS
  let query = supabase.from("students").select("id").eq("nis", nis);
  if (id) {
    query = query.neq("id", id);
  }
  const { data: existingStudent } = await query.maybeSingle();

  if (existingStudent) {
    return {
      success: false,
      error: `NIS "${nis}" sudah digunakan oleh siswa lain. Mohon gunakan NIS yang unik.`,
    };
  }

  if (id) {
    const { error } = await supabase
      .from("students")
      .update({
        nis,
        nisn: nisn || null,
        full_name,
        gender,
        class_id,
        parent_name: parent_name || null,
        parent_phone,
        wa_opt_in,
        active,
      })
      .eq("id", id);

    if (error) {
      return { success: false, error: "Gagal memperbarui data siswa: " + error.message };
    }
  } else {
    const { error } = await supabase.from("students").insert({
      nis,
      nisn: nisn || null,
      full_name,
      gender,
      class_id,
      parent_name: parent_name || null,
      parent_phone,
      wa_opt_in,
      active: true,
    });

    if (error) {
      return { success: false, error: "Gagal menambahkan siswa: " + error.message };
    }
  }

  revalidatePath("/siswa");
  return { success: true, message: "Data siswa berhasil disimpan" };
}

export async function toggleStudentActiveAction(
  id: string,
): Promise<ServerResponse<{ active: boolean }>> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) {
    return { success: false, error: "ID siswa tidak valid." };
  }
  const supabase = await createClient();

  const { data: student, error: readError } = await supabase
    .from("students")
    .select("active, auth_user_id")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) {
    return { success: false, error: "Gagal membaca status siswa." };
  }
  if (!student) {
    return { success: false, error: "Siswa tidak ditemukan." };
  }
  const active = !student.active;

  if (student.auth_user_id) {
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ active })
      .eq("id", student.auth_user_id);
    if (profileError) {
      return {
        success: false,
        error: "Gagal mengubah status akun siswa: " + profileError.message,
      };
    }
  }

  const { error } = await supabase
    .from("students")
    .update({ active })
    .eq("id", parsedId.data);

  if (error) {
    if (student.auth_user_id) {
      const { error: rollbackError } = await supabase
        .from("profiles")
        .update({ active: student.active })
        .eq("id", student.auth_user_id);
      if (rollbackError) {
        console.error("Could not restore student account status", {
          code: rollbackError.code,
        });
        return {
          success: false,
          error:
            "Gagal mengubah status siswa dan status akun tidak berhasil dipulihkan. Hubungi administrator.",
        };
      }
    }
    return { success: false, error: "Gagal mengubah status siswa: " + error.message };
  }

  revalidatePath("/siswa");
  revalidatePath("/dashboard");
  return {
    success: true,
    message: active
      ? "Siswa berhasil diaktifkan kembali"
      : "Siswa berhasil dinonaktifkan",
    data: { active },
  };
}

// ==========================================
// IMPOR CSV SISWA
// ==========================================

export interface CsvImportResult {
  total: number;
  successCount: number;
  errorCount: number;
  createdClassCount: number;
  academicYearName: string;
  errors: { row: number; nis?: string; name?: string; reason: string }[];
}

export async function importStudentsAction(
  rows: Array<{
    nis: string;
    nisn?: string;
    nama: string;
    jenis_kelamin: string;
    kelas: string; // nama kelas atau UUID
    nama_ortu?: string;
    no_wa_ortu: string;
  }>,
): Promise<ServerResponse<CsvImportResult>> {
  await requireRole(["admin"]);
  const rowsResult = studentImportRowsSchema.safeParse(rows);
  if (!rowsResult.success) {
    return {
      success: false,
      error: rowsResult.error.issues[0]?.message || "Data impor tidak valid.",
    };
  }
  const validatedRows = rowsResult.data;
  const supabase = await createClient();

  const { data: activeAcademicYear, error: academicYearError } = await supabase
    .from("academic_years")
    .select("id, name")
    .eq("is_active", true)
    .maybeSingle();
  if (academicYearError) {
    return {
      success: false,
      error: "Gagal membaca tahun ajaran aktif: " + academicYearError.message,
    };
  }
  if (!activeAcademicYear) {
    return {
      success: false,
      error:
        "Tahun ajaran aktif belum ditetapkan. Aktifkan tahun ajaran sebelum mengimpor siswa.",
    };
  }

  const [
    { data: classesData, error: classesError },
    { data: existingStudents, error: studentsError },
  ] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name")
      .eq("academic_year_id", activeAcademicYear.id),
    supabase.from("students").select("nis"),
  ]);
  if (classesError) {
    return {
      success: false,
      error: "Gagal membaca daftar kelas: " + classesError.message,
    };
  }
  if (studentsError) {
    return {
      success: false,
      error: "Gagal memeriksa NIS siswa yang sudah ada: " + studentsError.message,
    };
  }

  const classMap = new Map<string, string>();
  (classesData || []).forEach((c) => {
    classMap.set(importedClassLookupKey(c.name), c.id);
    classMap.set(importedClassLookupKey(c.id), c.id);
  });

  const existingNisSet = new Set(
    (existingStudents || []).map((student) => student.nis.trim().toLowerCase()),
  );
  const candidateRows: Array<{
    row: number;
    nis: string;
    nisn: string | null;
    full_name: string;
    gender: "L" | "P";
    class_name: string;
    class_key: string;
    parent_name: string | null;
    parent_phone: string;
    wa_opt_in: boolean;
    active: boolean;
  }> = [];

  const errors: { row: number; nis?: string; name?: string; reason: string }[] = [];
  const processedNisInBatch = new Set<string>();

  for (let i = 0; i < validatedRows.length; i++) {
    const rowNum = i + 1;
    const r = validatedRows[i];

    const nis = (r.nis || "").trim();
    const nama = (r.nama || "").trim();
    const jk = (r.jenis_kelamin || "").trim().toUpperCase();
    const className = normalizeImportedClassName(r.kelas || "");
    const classKey = importedClassLookupKey(className);
    const wa = normalizePhone(r.no_wa_ortu || "");

    // Validasi dasar
    if (!nis) {
      errors.push({ row: rowNum, name: nama, reason: "NIS tidak boleh kosong" });
      continue;
    }

    if (existingNisSet.has(nis.toLowerCase()) || processedNisInBatch.has(nis.toLowerCase())) {
      errors.push({
        row: rowNum,
        nis,
        name: nama,
        reason: `Duplikat NIS "${nis}" sudah terdaftar dalam sistem atau baris sebelumnya`,
      });
      continue;
    }

    if (!nama || nama.length < 2) {
      errors.push({ row: rowNum, nis, reason: "Nama siswa minimal 2 karakter" });
      continue;
    }

    if (jk !== "L" && jk !== "P") {
      errors.push({
        row: rowNum,
        nis,
        name: nama,
        reason: `Jenis kelamin tidak valid ("${r.jenis_kelamin}"). Harus "L" atau "P"`,
      });
      continue;
    }

    if (!className) {
      errors.push({
        row: rowNum,
        nis,
        name: nama,
        reason: "Nama kelas tidak boleh kosong",
      });
      continue;
    }

    if (!classMap.has(classKey) && inferImportedClassGrade(className) === null) {
      errors.push({
        row: rowNum,
        nis,
        name: nama,
        reason: `Tingkat kelas "${className}" tidak dapat dikenali. Contoh format: X IPA 2, XI IPS 1, atau 7A`,
      });
      continue;
    }

    if (!/^62\d{9,13}$/.test(wa)) {
      errors.push({
        row: rowNum,
        nis,
        name: nama,
        reason: `Nomor WhatsApp tidak valid ("${r.no_wa_ortu}"). Harus berformat 62xxxxxxxxxx (10-14 digit)`,
      });
      continue;
    }

    processedNisInBatch.add(nis.toLowerCase());
    candidateRows.push({
      row: rowNum,
      nis,
      nisn: r.nisn ? r.nisn.trim() : null,
      full_name: nama,
      gender: jk as "L" | "P",
      class_name: className,
      class_key: classKey,
      parent_name: r.nama_ortu ? r.nama_ortu.trim() : null,
      parent_phone: wa,
      wa_opt_in: true,
      active: true,
    });
  }

  const missingClasses = new Map<string, { name: string; grade: number }>();
  candidateRows.forEach((row) => {
    if (classMap.has(row.class_key) || missingClasses.has(row.class_key)) return;
    const grade = inferImportedClassGrade(row.class_name);
    if (grade !== null) {
      missingClasses.set(row.class_key, { name: row.class_name, grade });
    }
  });

  if (missingClasses.size > 0) {
    const newClasses = Array.from(missingClasses.values()).map((classInfo) => ({
      name: classInfo.name,
      grade: classInfo.grade,
      academic_year_id: activeAcademicYear.id,
    }));
    const { data: createdClasses, error: createClassesError } = await supabase
      .from("classes")
      .insert(newClasses)
      .select("id, name");
    if (createClassesError) {
      return {
        success: false,
        error: "Gagal membuat kelas baru untuk impor: " + createClassesError.message,
      };
    }
    (createdClasses || []).forEach((classItem) => {
      classMap.set(importedClassLookupKey(classItem.name), classItem.id);
    });
    if ((createdClasses || []).length !== newClasses.length) {
      return {
        success: false,
        error:
          "Kelas baru berhasil diproses tetapi pemetaan kelas tidak lengkap. Periksa menu Kelas sebelum mengulangi impor.",
      };
    }
  }

  const validRows: Array<{
    nis: string;
    nisn: string | null;
    full_name: string;
    gender: "L" | "P";
    class_id: string;
    parent_name: string | null;
    parent_phone: string;
    wa_opt_in: boolean;
    active: boolean;
  }> = [];
  candidateRows.forEach((row) => {
    const classId = classMap.get(row.class_key);
    if (!classId) {
      errors.push({
        row: row.row,
        nis: row.nis,
        name: row.full_name,
        reason: `Kelas "${row.class_name}" tidak dapat dipetakan ke database`,
      });
      return;
    }
    validRows.push({
      nis: row.nis,
      nisn: row.nisn,
      full_name: row.full_name,
      gender: row.gender,
      class_id: classId,
      parent_name: row.parent_name,
      parent_phone: row.parent_phone,
      wa_opt_in: row.wa_opt_in,
      active: row.active,
    });
  });

  // Simpan baris yang valid ke database
  if (validRows.length > 0) {
    const { error: insertError } = await supabase.from("students").insert(validRows);
    if (insertError) {
      return {
        success: false,
        error:
          "Gagal menyimpan siswa ke database: " +
          insertError.message +
          (missingClasses.size > 0
            ? " Kelas baru mungkin sudah dibuat; periksa menu Kelas sebelum mengulangi impor."
            : ""),
      };
    }
  }

  revalidatePath("/siswa");
  if (missingClasses.size > 0) revalidatePath("/kelas");

  return {
    success: true,
    message: `Proses impor selesai. ${validRows.length} berhasil, ${errors.length} gagal.${missingClasses.size > 0 ? ` ${missingClasses.size} kelas baru dibuat untuk tahun ajaran ${activeAcademicYear.name}.` : ""}`,
    data: {
      total: validatedRows.length,
      successCount: validRows.length,
      errorCount: errors.length,
      createdClassCount: missingClasses.size,
      academicYearName: activeAcademicYear.name,
      errors,
    },
  };
}

// ==========================================
// NAIK KELAS MASSAL
// ==========================================

export async function bulkPromoteStudentsAction(
  input: {
    source_class_id: string;
    target_class_id: string;
    student_ids: string[];
  },
): Promise<ServerResponse> {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const parsed = bulkPromoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Input naik kelas tidak valid",
    };
  }

  const { target_class_id, student_ids } = parsed.data;

  const { error } = await supabase
    .from("students")
    .update({ class_id: target_class_id })
    .in("id", student_ids);

  if (error) {
    return { success: false, error: "Gagal memindahkan siswa: " + error.message };
  }

  revalidatePath("/siswa");
  revalidatePath("/kelas");
  return {
    success: true,
    message: `Berhasil memindahkan ${student_ids.length} siswa ke kelas tujuan.`,
  };
}

export async function deleteStudentAction(
  id: string,
): Promise<ServerResponse<{ id: string }>> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) {
    return { success: false, error: "ID siswa tidak valid." };
  }

  const supabase = await createClient();
  const { data: student, error: readError } = await supabase
    .from("students")
    .select("id, auth_user_id")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) {
    return { success: false, error: "Gagal memeriksa data siswa." };
  }
  if (!student) {
    return { success: false, error: "Data siswa tidak ditemukan." };
  }

  if (student.auth_user_id) {
    const admin = createAdminClient();
    const { error: accountError } = await admin.auth.admin.deleteUser(
      student.auth_user_id,
    );
    if (accountError) {
      return {
        success: false,
        error: "Gagal menghapus akun login siswa: " + accountError.message,
      };
    }
  }

  const { error } = await supabase
    .from("students")
    .delete()
    .eq("id", parsedId.data);
  if (error) {
    return {
      success: false,
      error:
        "Akun login sudah dihapus, tetapi data siswa gagal dihapus. Data siswa tetap ada dan dapat dibuatkan akun kembali. " +
        error.message,
    };
  }

  for (const path of [
    "/siswa",
    "/cetak-kartu",
    "/laporan",
    "/dashboard",
    "/kelas",
    "/kelas-saya",
    "/scanner",
    "/notifikasi",
    "/audit",
  ]) {
    revalidatePath(path);
  }

  return {
    success: true,
    message: "Data siswa dan catatan terkait berhasil dihapus.",
    data: { id: student.id },
  };
}

// ==========================================
// TERBITKAN ULANG QR SISWA
// ==========================================

export async function reissueStudentQrAction(
  studentId: string,
): Promise<ServerResponse<{ newVersion: number }>> {
  await requireRole(["admin", "wali_kelas"]);
  const parsedStudentId = z.uuid().safeParse(studentId);
  if (!parsedStudentId.success) {
    return { success: false, error: "ID siswa tidak valid." };
  }
  const supabase = await createClient();

  // Ambil qr_version saat ini
  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("id, full_name, qr_version")
    .eq("id", parsedStudentId.data)
    .single();

  if (fetchError || !student) {
    return {
      success: false,
      error: "Siswa tidak ditemukan: " + (fetchError?.message || ""),
    };
  }

  const currentVer = student.qr_version || 1;
  const newVer = currentVer + 1;

  const { error: updateError } = await supabase
    .from("students")
    .update({ qr_version: newVer })
    .eq("id", parsedStudentId.data);

  if (updateError) {
    return {
      success: false,
      error: "Gagal memperbarui versi QR: " + updateError.message,
    };
  }

  revalidatePath("/siswa");
  revalidatePath("/cetak-kartu");

  return {
    success: true,
    message: `Kode QR siswa "${student.full_name}" berhasil diterbitkan ulang ke versi ${newVer}. Kartu lama otomatis tidak dapat digunakan lagi.`,
    data: { newVersion: newVer },
  };
}
