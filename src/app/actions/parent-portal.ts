"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import {
  DEFAULT_NOTIFICATION_TEMPLATES,
  renderNotificationTemplate,
} from "@/lib/wa/templates";
import { normalizeIndonesianPhone } from "@/lib/wa/process-queue";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createParentAccessLink } from "@/lib/parent-portal/server";

const studentIdSchema = z.uuid();

export interface ParentPortalActionResult {
  success: boolean;
  message: string;
  url?: string;
  expiresAt?: string;
}

async function findAccessibleStudent(
  studentId: string,
  userId: string,
  role: string,
) {
  const supabase = await createClient();
  const { data: student, error } = await supabase
    .from("students")
    .select("id, full_name, class_id, parent_name, parent_phone, wa_opt_in")
    .eq("id", studentId)
    .eq("active", true)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal memeriksa akses siswa: ${error.message}`);
  }
  if (!student || role === "admin") return student;

  const { data: ownedClass, error: classError } = await supabase
    .from("classes")
    .select("id")
    .eq("id", student.class_id)
    .eq("homeroom_teacher_id", userId)
    .maybeSingle();
  if (classError) {
    throw new Error(`Gagal memeriksa kelas binaan: ${classError.message}`);
  }
  if (!ownedClass) return null;

  return student;
}

export async function createParentPortalLinkAction(
  studentId: string,
): Promise<ParentPortalActionResult> {
  const { user, profile } = await requireRole(["admin", "wali_kelas"]);
  const parsedId = studentIdSchema.safeParse(studentId);
  if (!parsedId.success) {
    return { success: false, message: "ID siswa tidak valid." };
  }

  try {
    const student = await findAccessibleStudent(
      parsedId.data,
      user.id,
      profile.role,
    );
    if (!student) {
      return { success: false, message: "Siswa tidak ditemukan atau nonaktif." };
    }

    const link = await createParentAccessLink(student.id, true);
    revalidatePath("/siswa");
    revalidatePath("/kelas-saya");
    return {
      success: true,
      message: "Tautan dibuat. Simpan sekarang karena tautan hanya ditampilkan sekali.",
      url: link.url,
      expiresAt: link.expiresAt,
    };
  } catch (error) {
    console.error("Gagal membuat tautan portal orang tua:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Tautan orang tua tidak dapat dibuat.",
    };
  }
}

export async function revokeParentPortalLinkAction(
  studentId: string,
): Promise<ParentPortalActionResult> {
  const { user, profile } = await requireRole(["admin", "wali_kelas"]);
  const parsedId = studentIdSchema.safeParse(studentId);
  if (!parsedId.success) {
    return { success: false, message: "ID siswa tidak valid." };
  }

  try {
    const student = await findAccessibleStudent(
      parsedId.data,
      user.id,
      profile.role,
    );
    if (!student) {
      return { success: false, message: "Siswa tidak ditemukan atau nonaktif." };
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from("parent_access_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("student_id", student.id)
      .is("revoked_at", null);
    if (error) throw error;

    revalidatePath("/siswa");
    revalidatePath("/kelas-saya");
    return { success: true, message: "Semua tautan orang tua siswa telah dicabut." };
  } catch (error) {
    console.error("Gagal mencabut tautan portal orang tua:", error);
    return {
      success: false,
      message: "Tautan orang tua tidak dapat dicabut.",
    };
  }
}

export async function queueParentPortalLinkAction(
  studentId: string,
): Promise<ParentPortalActionResult> {
  const { user, profile } = await requireRole(["admin", "wali_kelas"]);
  const parsedId = studentIdSchema.safeParse(studentId);
  if (!parsedId.success) {
    return { success: false, message: "ID siswa tidak valid." };
  }

  try {
    const student = await findAccessibleStudent(
      parsedId.data,
      user.id,
      profile.role,
    );
    if (!student) {
      return { success: false, message: "Siswa tidak ditemukan atau nonaktif." };
    }
    if (!student.wa_opt_in || !student.parent_phone) {
      return {
        success: false,
        message: "Nomor WhatsApp belum tersedia atau belum memberi izin.",
      };
    }
    normalizeIndonesianPhone(student.parent_phone);

    const supabase = await createClient();
    const [
      { data: classRow, error: classError },
      { data: settings, error: settingsError },
    ] = await Promise.all([
      supabase.from("classes").select("name").eq("id", student.class_id).maybeSingle(),
      supabase
        .from("attendance_settings")
        .select("template_parent_portal")
        .eq("id", true)
        .maybeSingle(),
    ]);
    if (classError) throw classError;
    if (settingsError) throw settingsError;
    if (!classRow) throw new Error("Kelas siswa tidak ditemukan.");

    const template =
      settings?.template_parent_portal ??
      DEFAULT_NOTIFICATION_TEMPLATES.template_parent_portal;
    const message = renderNotificationTemplate(template, {
      nama_ortu: student.parent_name || "orang tua/wali",
      nama_siswa: student.full_name,
      kelas: classRow.name,
      link: "{link}",
    });

    const admin = createAdminClient();
    const { error } = await admin.from("notification_queue").insert({
      student_id: student.id,
      type: "parent_portal",
      message,
      status: "pending",
    });
    if (error) throw error;

    revalidatePath("/notifikasi");
    return {
      success: true,
      message: "Tautan baru masuk antrean WA dan dibuat saat pesan dikirim.",
    };
  } catch (error) {
    console.error("Gagal mengantrekan tautan portal orang tua:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Tautan orang tua tidak dapat dimasukkan ke antrean.",
    };
  }
}
