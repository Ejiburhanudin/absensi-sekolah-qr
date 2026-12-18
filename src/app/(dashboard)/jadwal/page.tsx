import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClassScheduleAdmin } from "@/components/class-schedule-admin";
import type { Class, ClassSchedule } from "@/types/database";

export const metadata = {
  title: "Jadwal Pelajaran | Absensi Sekolah QR",
};

export default async function JadwalPage({
  searchParams,
}: {
  searchParams: Promise<{ class_id?: string }>;
}) {
  const { user, profile } = await requireRole(["admin", "guru", "wali_kelas"]);
  const supabase = await createClient();
  let classesQuery = supabase
    .from("classes")
    .select("id, name, grade, academic_year_id, homeroom_teacher_id, created_at, updated_at")
    .order("grade", { ascending: true })
    .order("name", { ascending: true });

  if (profile.role !== "admin") {
    classesQuery = classesQuery.eq("homeroom_teacher_id", user.id);
  }

  const [{ data: classRows, error: classesError }, params] = await Promise.all([
    classesQuery,
    searchParams,
  ]);
  if (classesError) {
    throw new Error(`Gagal memuat daftar kelas: ${classesError.message}`);
  }

  const classes = (classRows ?? []) as Class[];
  const selectedClass =
    classes.find((classItem) => classItem.id === params.class_id) ?? classes[0];
  const { data: scheduleRows, error: schedulesError } = selectedClass
    ? await supabase
        .from("class_schedules")
        .select("*")
        .eq("class_id", selectedClass.id)
        .order("day_of_week", { ascending: true })
        .order("lesson_number", { ascending: true })
    : { data: [], error: null };
  if (schedulesError) {
    throw new Error(`Gagal memuat jadwal kelas: ${schedulesError.message}`);
  }

  return (
    <ClassScheduleAdmin
      classes={classes}
      selectedClassId={selectedClass?.id ?? ""}
      schedules={(scheduleRows ?? []) as ClassSchedule[]}
      isAdmin={profile.role === "admin"}
    />
  );
}
