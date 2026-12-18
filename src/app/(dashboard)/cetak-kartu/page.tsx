import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CardPrintClient } from "@/components/card-print-client";
import type { Class, Student, AttendanceSettings } from "@/types/database";

export const metadata = {
  title: "Cetak Kartu Siswa | Absensi Sekolah QR",
};

export default async function CetakKartuPage() {
  const { user, profile } = await requireRole(["admin", "wali_kelas"]);
  const supabase = await createClient();

  // 1. Ambil nama sekolah dari pengaturan
  let schoolName = process.env.NEXT_PUBLIC_SCHOOL_NAME || "SMP NEGERI 1 INDONESIA";
  const { data: settingsData } = await supabase
    .from("attendance_settings")
    .select("*")
    .maybeSingle();

  const settings = settingsData as unknown as AttendanceSettings | null;
  if (settings && (settings as unknown as { school_name?: string }).school_name) {
    schoolName = (settings as unknown as { school_name: string }).school_name;
  }

  // 2. Ambil daftar kelas yang diizinkan untuk peran saat ini
  let classQuery = supabase
    .from("classes")
    .select("*")
    .order("grade", { ascending: true })
    .order("name", { ascending: true });

  if (profile.role === "wali_kelas") {
    classQuery = classQuery.eq("homeroom_teacher_id", user.id);
  }

  const { data: classesData } = await classQuery;
  const classes = (classesData || []) as unknown as Class[];

  // 3. Ambil daftar siswa aktif
  let studentQuery = supabase
    .from("students")
    .select("*, classes(*)")
    .eq("active", true)
    .order("nis", { ascending: true });

  if (profile.role === "wali_kelas") {
    const classIds = classes.map((c) => c.id);
    if (classIds.length > 0) {
      studentQuery = studentQuery.in("class_id", classIds);
    } else {
      studentQuery = studentQuery.eq("id", "00000000-0000-0000-0000-000000000000"); // kosong
    }
  }

  const { data: studentsData } = await studentQuery;
  const students = (studentsData || []) as unknown as Array<
    Student & { classes?: Class | null }
  >;

  return (
    <CardPrintClient
      classes={classes}
      students={students}
      schoolName={schoolName}
    />
  );
}
