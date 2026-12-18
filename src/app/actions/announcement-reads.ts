"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const announcementIdsSchema = z.array(z.uuid()).min(1).max(100);

export async function markStudentAnnouncementsReadAction(
  announcementIds: string[],
): Promise<{ success: boolean; error?: string }> {
  const parsedIds = announcementIdsSchema.safeParse(announcementIds);
  if (!parsedIds.success) {
    return { success: false, error: "Daftar pengumuman tidak valid." };
  }

  await requireRole(["siswa"]);
  const supabase = await createClient();
  const { data: studentProfiles, error: profileError } = await supabase.rpc(
    "get_student_portal_profile",
  );
  if (profileError) {
    return {
      success: false,
      error: `Gagal memverifikasi akun siswa: ${profileError.message}`,
    };
  }

  const student = studentProfiles?.[0];
  if (!student) {
    return {
      success: false,
      error: "Akun belum terhubung ke data siswa aktif.",
    };
  }

  const { data: visibleAnnouncements, error: announcementsError } =
    await supabase
      .from("school_announcements")
      .select("id")
      .in("id", parsedIds.data)
      .eq("published", true);
  if (announcementsError) {
    return {
      success: false,
      error: `Gagal memverifikasi pengumuman: ${announcementsError.message}`,
    };
  }

  const readRows = (visibleAnnouncements ?? []).map((announcement) => ({
    student_id: student.student_id,
    announcement_id: announcement.id,
  }));
  if (readRows.length === 0) {
    return { success: true };
  }

  const { error: saveError } = await supabase
    .from("student_announcement_reads")
    .upsert(readRows, {
      onConflict: "student_id,announcement_id",
      ignoreDuplicates: true,
    });
  if (saveError) {
    return {
      success: false,
      error: `Gagal menyimpan status baca: ${saveError.message}`,
    };
  }

  revalidatePath("/(dashboard)/pengumuman-siswa", "layout");
  return { success: true };
}
