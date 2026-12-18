"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  classScheduleIdSchema,
  classScheduleSchema,
} from "@/types/class-schedule";

export type ClassScheduleActionResult = {
  success: boolean;
  message?: string;
  error?: string;
};

export async function saveClassScheduleAction(
  formData: FormData,
): Promise<ClassScheduleActionResult> {
  const { user, profile } = await requireRole(["admin", "guru", "wali_kelas"]);
  const rawId = formData.get("id");
  const parsed = classScheduleSchema.safeParse({
    id: typeof rawId === "string" && rawId ? rawId : undefined,
    class_id: formData.get("class_id"),
    day_of_week: formData.get("day_of_week"),
    lesson_number: formData.get("lesson_number"),
    start_time: formData.get("start_time"),
    end_time: formData.get("end_time"),
    subject_name: formData.get("subject_name"),
    teacher_name: formData.get("teacher_name") ?? "",
    room: formData.get("room") ?? "",
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data jadwal tidak valid.",
    };
  }

  const supabase = await createClient();
  if (profile.role !== "admin") {
    const { data: assignedClass, error: assignmentError } = await supabase
      .from("classes")
      .select("id")
      .eq("id", parsed.data.class_id)
      .eq("homeroom_teacher_id", user.id)
      .maybeSingle();
    if (assignmentError) {
      return {
        success: false,
        error: `Gagal memverifikasi penugasan kelas: ${assignmentError.message}`,
      };
    }
    if (!assignedClass) {
      return {
        success: false,
        error: "Anda hanya dapat mengelola jadwal kelas yang ditugaskan kepada Anda.",
      };
    }
  }

  const values = {
    class_id: parsed.data.class_id,
    day_of_week: parsed.data.day_of_week,
    lesson_number: parsed.data.lesson_number,
    start_time: parsed.data.start_time,
    end_time: parsed.data.end_time,
    subject_name: parsed.data.subject_name,
    teacher_name: parsed.data.teacher_name || null,
    room: parsed.data.room || null,
  };

  const result = parsed.data.id
    ? await supabase
        .from("class_schedules")
        .update(values)
        .eq("id", parsed.data.id)
        .eq("class_id", parsed.data.class_id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("class_schedules")
        .insert(values)
        .select("id")
        .maybeSingle();

  if (result.error?.code === "23505") {
    return {
      success: false,
      error: "Jam pelajaran tersebut sudah terisi untuk kelas dan hari ini.",
    };
  }
  if (result.error) {
    return {
      success: false,
      error: `Gagal menyimpan jadwal: ${result.error.message}`,
    };
  }
  if (!result.data) {
    return {
      success: false,
      error: "Jadwal tidak ditemukan atau tidak dapat disimpan.",
    };
  }

  revalidatePath("/jadwal");
  revalidatePath("/dashboard");
  return {
    success: true,
    message: parsed.data.id ? "Jadwal berhasil diperbarui." : "Jadwal berhasil ditambahkan.",
  };
}

export async function deleteClassScheduleAction(
  scheduleId: string,
): Promise<ClassScheduleActionResult> {
  const { user, profile } = await requireRole(["admin", "guru", "wali_kelas"]);
  const id = classScheduleIdSchema.safeParse(scheduleId);
  if (!id.success) {
    return { success: false, error: "ID jadwal tidak valid." };
  }

  const supabase = await createClient();
  if (profile.role !== "admin") {
    const { data: schedule, error: scheduleLookupError } = await supabase
      .from("class_schedules")
      .select("class_id")
      .eq("id", id.data)
      .maybeSingle();
    if (scheduleLookupError) {
      return {
        success: false,
        error: `Gagal memverifikasi jadwal: ${scheduleLookupError.message}`,
      };
    }
    if (!schedule) {
      return { success: false, error: "Jadwal tidak ditemukan." };
    }

    const { data: assignedClass, error: assignmentError } = await supabase
      .from("classes")
      .select("id")
      .eq("id", schedule.class_id)
      .eq("homeroom_teacher_id", user.id)
      .maybeSingle();
    if (assignmentError) {
      return {
        success: false,
        error: `Gagal memverifikasi penugasan kelas: ${assignmentError.message}`,
      };
    }
    if (!assignedClass) {
      return {
        success: false,
        error: "Anda hanya dapat mengelola jadwal kelas yang ditugaskan kepada Anda.",
      };
    }
  }

  const { data, error } = await supabase
    .from("class_schedules")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();

  if (error) {
    return { success: false, error: `Gagal menghapus jadwal: ${error.message}` };
  }
  if (!data) {
    return { success: false, error: "Jadwal tidak ditemukan." };
  }

  revalidatePath("/jadwal");
  revalidatePath("/dashboard");
  return { success: true, message: "Jadwal berhasil dihapus." };
}
