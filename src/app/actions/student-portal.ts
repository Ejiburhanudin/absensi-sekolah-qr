"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  schoolAnnouncementSchema,
  schoolAnnouncementIdSchema,
  studentGuardianContactSchema,
  studentNotificationIdSchema,
} from "@/types/student-portal";

export type StudentPortalActionResult = {
  success: boolean;
  message?: string;
  error?: string;
};

function getString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function saveSchoolAnnouncementAction(
  formData: FormData,
): Promise<StudentPortalActionResult> {
  const { user, profile } = await requireRole([
    "admin",
    "guru",
    "wali_kelas",
  ]);
  const parsed = schoolAnnouncementSchema.safeParse({
    id: getString(formData, "id") || undefined,
    title: getString(formData, "title"),
    body: getString(formData, "body"),
    kind: getString(formData, "kind"),
    target_class_id: getString(formData, "target_class_id"),
    due_date: getString(formData, "due_date"),
    published: formData.get("published") === "on",
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pengumuman tidak valid.",
    };
  }

  const supabase = await createClient();
  if (profile.role !== "admin") {
    if (!parsed.data.target_class_id) {
      return {
        success: false,
        error: "Guru hanya dapat menargetkan kelas yang ditugaskan.",
      };
    }

    const { data: assignedClass, error: classError } = await supabase
      .from("classes")
      .select("id")
      .eq("id", parsed.data.target_class_id)
      .eq("homeroom_teacher_id", user.id)
      .maybeSingle();
    if (classError) {
      return {
        success: false,
        error: `Gagal memeriksa kelas yang ditugaskan: ${classError.message}`,
      };
    }
    if (!assignedClass) {
      return {
        success: false,
        error: "Anda hanya dapat membuat konten untuk kelas yang ditugaskan.",
      };
    }
  }

  const values = {
    title: parsed.data.title,
    body: parsed.data.body,
    kind: parsed.data.kind,
    target_class_id: parsed.data.target_class_id,
    due_date: parsed.data.kind === "task" ? parsed.data.due_date : null,
    published: parsed.data.published,
  };
  const result = parsed.data.id
    ? await supabase
        .from("school_announcements")
        .update(values)
        .eq("id", parsed.data.id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("school_announcements")
        .insert({ ...values, created_by: user.id })
        .select("id")
        .maybeSingle();

  if (result.error) {
    return {
      success: false,
      error: `Gagal menyimpan pengumuman: ${result.error.message}`,
    };
  }
  if (!result.data) {
    return {
      success: false,
      error: "Pengumuman tidak ditemukan atau tidak dapat disimpan.",
    };
  }

  revalidatePath("/pengumuman");
  revalidatePath("/pengumuman-siswa");
  revalidatePath("/login");
  revalidatePath("/dashboard");
  return {
    success: true,
    message: parsed.data.id
      ? "Pengumuman berhasil diperbarui."
      : "Pengumuman berhasil ditambahkan.",
  };
}

export async function deleteSchoolAnnouncementAction(
  announcementId: string,
): Promise<StudentPortalActionResult> {
  await requireRole(["admin", "guru", "wali_kelas"]);
  const id = schoolAnnouncementIdSchema.safeParse(announcementId);
  if (!id.success) {
    return { success: false, error: "ID pengumuman tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("school_announcements")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) {
    return {
      success: false,
      error: `Gagal menghapus pengumuman: ${error.message}`,
    };
  }
  if (!data) {
    return { success: false, error: "Pengumuman tidak ditemukan." };
  }

  revalidatePath("/pengumuman");
  revalidatePath("/pengumuman-siswa");
  revalidatePath("/login");
  revalidatePath("/dashboard");
  return { success: true, message: "Pengumuman berhasil dihapus." };
}

export async function updateStudentGuardianContactAction(
  formData: FormData,
): Promise<StudentPortalActionResult> {
  await requireRole(["siswa"]);
  const parsed = studentGuardianContactSchema.safeParse({
    parent_name: getString(formData, "parent_name"),
    parent_phone: getString(formData, "parent_phone"),
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data kontak tidak valid.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_student_guardian_contact", {
    p_parent_name: parsed.data.parent_name,
    p_parent_phone: parsed.data.parent_phone,
  });
  if (error) {
    return {
      success: false,
      error: `Gagal memperbarui kontak wali: ${error.message}`,
    };
  }

  revalidatePath("/profil-wali");
  revalidatePath("/pengaturan");
  return { success: true, message: "Kontak orang tua/wali berhasil diperbarui." };
}

export async function markStudentNotificationReadAction(
  formData: FormData,
): Promise<void> {
  await requireRole(["siswa"]);
  const parsedId = studentNotificationIdSchema.safeParse(
    getString(formData, "notification_id"),
  );
  if (!parsedId.success) {
    throw new Error("ID notifikasi tidak valid.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_student_notification_read", {
    p_notification_id: parsedId.data,
  });
  if (error) {
    throw new Error(`Gagal menandai notifikasi: ${error.message}`);
  }

  revalidatePath("/pemberitahuan");
  revalidatePath("/(dashboard)/pemberitahuan", "layout");
  revalidatePath("/dashboard");
}
