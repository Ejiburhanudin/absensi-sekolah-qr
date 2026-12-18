import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClassClient } from "@/components/class-client";
import type { Class, AcademicYear, Profile } from "@/types/database";

export const metadata = {
  title: "Data Kelas | Absensi Sekolah QR",
};

export default async function KelasPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const [classesRes, yearsRes, teachersRes] = await Promise.all([
    supabase
      .from("classes")
      .select("*, academic_years(*), profiles(*)")
      .order("grade", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("academic_years").select("*").order("start_date", { ascending: false }),
    supabase
      .from("profiles")
      .select("*")
      .in("role", ["guru", "wali_kelas", "admin"])
      .order("full_name", { ascending: true }),
  ]);

  const classes = (classesRes.data || []) as unknown as Array<
    Class & { academic_years?: AcademicYear | null; profiles?: Profile | null }
  >;
  const academicYears = (yearsRes.data || []) as unknown as AcademicYear[];
  const teachers = (teachersRes.data || []) as unknown as Profile[];

  return (
    <ClassClient
      initialClasses={classes}
      academicYears={academicYears}
      teachers={teachers}
    />
  );
}
