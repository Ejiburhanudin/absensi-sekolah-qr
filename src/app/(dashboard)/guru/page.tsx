import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TeacherClient } from "@/components/teacher-client";
import type { Profile } from "@/types/database";

export const metadata = {
  title: "Data Guru & Wali | Absensi Sekolah QR",
};

export default async function GuruPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .in("role", ["guru", "wali_kelas", "admin"])
    .order("created_at", { ascending: false });

  return <TeacherClient initialTeachers={(profiles || []) as unknown as Profile[]} />;
}
