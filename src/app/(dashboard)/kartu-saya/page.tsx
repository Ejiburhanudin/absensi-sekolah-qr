import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudentQrCard } from "@/components/student-qr-card";
import type { AttendanceSettings } from "@/types/database";

export const metadata = {
  title: "Kartu QR Saya | Absensi Sekolah QR",
};

export default async function StudentQrCardPage() {
  await requireRole(["siswa"]);
  const supabase = await createClient();
  const { data: settingsData, error: settingsError } = await supabase
    .from("attendance_settings")
    .select("*")
    .maybeSingle();
  if (settingsError) {
    throw new Error(`Gagal memuat pengaturan sekolah: ${settingsError.message}`);
  }
  const settings = settingsData as unknown as AttendanceSettings | null;
  const schoolName =
    (settings as unknown as { school_name?: string } | null)?.school_name ||
    process.env.NEXT_PUBLIC_SCHOOL_NAME ||
    "SMP NEGERI 1 INDONESIA";

  const { data: studentProfiles, error } = await supabase.rpc(
    "get_student_portal_profile",
  );
  if (error) {
    throw new Error(`Gagal memuat kartu siswa: ${error.message}`);
  }

  const student = studentProfiles?.[0];
  if (!student) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
        <h1 className="text-xl font-bold">Akun belum terhubung</h1>
        <p className="mt-2 text-sm leading-6">
          Data akun ini belum terhubung ke siswa aktif. Hubungi administrator
          sekolah untuk mendapatkan bantuan.
        </p>
      </section>
    );
  }

  return (
    <StudentQrCard
      studentId={student.student_id}
      fullName={student.full_name}
      nis={student.nis}
      className={student.class_name}
      schoolName={schoolName}
    />
  );
}
