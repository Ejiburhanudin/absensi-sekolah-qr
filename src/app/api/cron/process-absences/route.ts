import { NextRequest, NextResponse } from "next/server";
import { processAbsentAttendance } from "@/lib/attendance/process-absences";
import type { AbsenceRepository } from "@/lib/attendance/process-absences";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCronAuthorized } from "@/lib/wa/cron-auth";

function createAbsenceRepository(): AbsenceRepository {
  const supabase = createAdminClient();
  return {
    async findSettings() {
      const { data, error } = await supabase
        .from("attendance_settings")
        .select("clock_in_end, school_days, notify_on_absent, template_absent")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async isHoliday(date) {
      const { data, error } = await supabase
        .from("holidays")
        .select("date")
        .eq("date", date)
        .maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },
    async listActiveStudents() {
      const { data, error } = await supabase
        .from("students")
        .select("id, full_name, wa_opt_in")
        .eq("active", true);
      if (error) throw error;
      return data ?? [];
    },
    async listAttendanceStudentIds(date) {
      const { data, error } = await supabase
        .from("attendance")
        .select("student_id")
        .eq("date", date);
      if (error) throw error;
      return (data ?? []).map((attendance) => attendance.student_id);
    },
    async insertAbsentAttendance(students, date) {
      const { data, error } = await supabase
        .from("attendance")
        .upsert(
          students.map((student) => ({
            student_id: student.id,
            date,
            status: "alpa" as const,
            source: "manual" as const,
            note: "Dibuat otomatis oleh job alpa.",
          })),
          { onConflict: "student_id,date", ignoreDuplicates: true },
        )
        .select("student_id");
      if (error) throw error;
      return (data ?? []).map((attendance) => attendance.student_id);
    },
    async enqueueAbsentNotifications(notifications) {
      const { error } = await supabase.from("notification_queue").insert(
        notifications.map(({ studentId, message }) => ({
          student_id: studentId,
          type: "absent" as const,
          message,
          status: "pending" as const,
        })),
      );
      if (error) throw error;
    },
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!isCronAuthorized(request)) {
    return NextResponse.json(
      { success: false, message: "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    const result = await processAbsentAttendance(createAbsenceRepository());
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Absence cron failed:", error);
    return NextResponse.json(
      { success: false, message: "Gagal memproses absensi alpa." },
      { status: 500 },
    );
  }
}
