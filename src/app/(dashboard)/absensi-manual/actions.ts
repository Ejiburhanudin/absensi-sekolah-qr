"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { saveManualAttendanceBatch } from "@/lib/attendance/manual";
import { manualEntrySchema } from "@/lib/attendance/manual";
import type { ManualAttendanceRepository } from "@/lib/attendance/manual";
import { createClient } from "@/lib/supabase/server";

const formSchema = z.object({
  class_id: z.uuid(),
  date: z.iso.date(),
  entries: z.array(manualEntrySchema).min(1).max(500),
});

export async function saveManualAttendance(formData: FormData): Promise<void> {
  const { user } = await requireRole(["wali_kelas", "guru"]);
  const parsed = formSchema.safeParse({
    class_id: formData.get("class_id"),
    date: formData.get("date"),
    entries: formData.getAll("student_id").map((studentId, index) => ({
      student_id: String(studentId),
      status: String(formData.getAll("status")[index] ?? ""),
      note: String(formData.getAll("note")[index] ?? ""),
    })),
  });
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message || "Data absensi manual tidak valid.",
    );
  }

  const seenStudentIds = new Set<string>();
  const entries = parsed.data.entries;
  for (const entry of entries) {
    if (seenStudentIds.has(entry.student_id)) {
      throw new Error("Satu siswa hanya boleh muncul sekali dalam satu simpan.");
    }
    seenStudentIds.add(entry.student_id);
  }

  const supabase = await createClient();
  const { data: homeroomClass, error: classError } = await supabase
    .from("classes")
    .select("id")
    .eq("id", parsed.data.class_id)
    .eq("homeroom_teacher_id", user.id)
    .maybeSingle();
  if (classError) {
    throw new Error(`Gagal memverifikasi kelas: ${classError.message}`);
  }
  if (!homeroomClass) {
    throw new Error("Anda hanya dapat mengubah absensi kelas yang ditugaskan kepada Anda.");
  }

  const studentIds = entries.map((entry) => entry.student_id);
  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id")
    .eq("class_id", parsed.data.class_id)
    .in("id", studentIds);
  if (studentsError) {
    throw new Error(`Gagal memverifikasi daftar siswa: ${studentsError.message}`);
  }
  if ((students ?? []).length !== studentIds.length) {
    throw new Error("Daftar siswa tidak cocok dengan kelas yang dipilih.");
  }

  const { data: existingAttendance, error: attendanceError } = await supabase
    .from("attendance")
    .select("student_id, status")
    .eq("date", parsed.data.date)
    .in("student_id", studentIds);
  if (attendanceError) {
    throw new Error(`Gagal membaca absensi saat ini: ${attendanceError.message}`);
  }

  const repository: ManualAttendanceRepository = {
    async upsert(records) {
      const { error } = await supabase
        .from("attendance")
        .upsert(records, { onConflict: "student_id,date" });
      if (error) {
        throw new Error(`Gagal menyimpan absensi: ${error.message}`);
      }
    },
  };
  const savedCount = await saveManualAttendanceBatch({
    entries,
    date: parsed.data.date,
    recordedBy: user.id,
    existingAttendance: existingAttendance ?? [],
    repository,
  });

  revalidatePath("/absensi-manual");
  revalidatePath("/kelas-saya");
  revalidatePath("/dashboard");
  redirect(
    `/absensi-manual?class_id=${parsed.data.class_id}&date=${parsed.data.date}&saved=${savedCount}`,
  );
}
