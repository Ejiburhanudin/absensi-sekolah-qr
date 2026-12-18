"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { studentLoginEmail } from "@/lib/students/login";

export async function createStudentAccountAction(studentId: string): Promise<{
  success: boolean;
  error?: string;
  data?: {
    nis: string;
    fullName: string;
    authUserId: string;
    temporaryPassword: string;
  };
}> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(studentId);
  if (!parsedId.success) {
    return { success: false, error: "ID siswa tidak valid." };
  }

  const admin = createAdminClient();
  const { data: student, error: studentError } = await admin
    .from("students")
    .select("id, nis, full_name, active, auth_user_id")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (studentError) {
    return { success: false, error: "Gagal memeriksa data siswa." };
  }
  if (!student) {
    return { success: false, error: "Siswa tidak ditemukan." };
  }
  if (!student.active) {
    return { success: false, error: "Aktifkan siswa sebelum membuat akun." };
  }
  if (student.auth_user_id) {
    return { success: false, error: "Siswa ini sudah memiliki akun." };
  }

  const temporaryPassword = randomBytes(18).toString("base64url");
  const { data: authData, error: authError } =
    await admin.auth.admin.createUser({
      email: studentLoginEmail(student.nis),
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: {
        full_name: student.full_name,
        must_change_password: true,
      },
    });

  if (authError || !authData.user) {
    return {
      success: false,
      error:
        authError?.code === "email_exists"
          ? "Akun untuk NIS ini sudah terdaftar tetapi belum terhubung. Hubungi administrator."
          : "Gagal membuat akun siswa. Silakan coba lagi.",
    };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: authData.user.id,
    role: "siswa",
    full_name: student.full_name,
    active: true,
  });

  if (profileError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(
      authData.user.id,
    );
    if (cleanupError) {
      console.error("Could not roll back student auth user", {
        code: cleanupError.code,
      });
      return {
        success: false,
        error:
          "Profil siswa gagal dibuat dan pembersihan akun juga gagal. Hubungi administrator sebelum mencoba lagi.",
      };
    }

    return {
      success: false,
      error: "Gagal membuat profil akun siswa. Silakan coba lagi.",
    };
  }

  const { data: linkedStudent, error: linkError } = await admin
    .from("students")
    .update({ auth_user_id: authData.user.id })
    .eq("id", student.id)
    .is("auth_user_id", null)
    .select("id")
    .maybeSingle();

  if (linkError || !linkedStudent) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(
      authData.user.id,
    );
    if (cleanupError) {
      console.error("Could not roll back unlinked student auth user", {
        code: cleanupError.code,
      });
      return {
        success: false,
        error:
          "Akun gagal ditautkan dan pembersihan akun juga gagal. Hubungi administrator.",
      };
    }
    return {
      success: false,
      error: linkError
        ? "Gagal menghubungkan akun dengan siswa."
        : "Akun siswa sudah dibuat oleh proses lain. Muat ulang halaman.",
    };
  }

  revalidatePath("/siswa");
  return {
    success: true,
    data: {
      nis: student.nis,
      fullName: student.full_name,
      authUserId: authData.user.id,
      temporaryPassword,
    },
  };
}

export async function resetStudentAccountPasswordAction(
  studentId: string,
): Promise<{
  success: boolean;
  error?: string;
  data?: { nis: string; fullName: string; temporaryPassword: string };
}> {
  await requireRole(["admin"]);
  const parsedId = z.uuid().safeParse(studentId);
  if (!parsedId.success) {
    return { success: false, error: "ID siswa tidak valid." };
  }

  const admin = createAdminClient();
  const { data: student, error: studentError } = await admin
    .from("students")
    .select("nis, full_name, active, auth_user_id")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (studentError) {
    return { success: false, error: "Gagal memeriksa data siswa." };
  }
  if (!student) {
    return { success: false, error: "Siswa tidak ditemukan." };
  }
  if (!student.active) {
    return {
      success: false,
      error: "Aktifkan siswa sebelum mereset kata sandi.",
    };
  }
  if (!student.auth_user_id) {
    return { success: false, error: "Siswa ini belum memiliki akun login." };
  }

  const temporaryPassword = randomBytes(18).toString("base64url");
  const { error: updateError } = await admin.auth.admin.updateUserById(
    student.auth_user_id,
    {
      password: temporaryPassword,
      user_metadata: {
        full_name: student.full_name,
        must_change_password: true,
      },
    },
  );

  if (updateError) {
    console.error("Could not reset student password", {
      code: updateError.code,
    });
    return {
      success: false,
      error: "Gagal mereset kata sandi siswa. Silakan coba lagi.",
    };
  }

  revalidatePath("/siswa");
  return {
    success: true,
    data: {
      nis: student.nis,
      fullName: student.full_name,
      temporaryPassword,
    },
  };
}
