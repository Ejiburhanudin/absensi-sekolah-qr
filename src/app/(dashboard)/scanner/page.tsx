import { ScannerClient } from "@/components/scanner-client";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Pemindai QR | Absensi Sekolah QR",
  manifest: "/scanner.webmanifest",
};

export default async function ScannerPage() {
  const { user, profile } = await requireRole(["admin", "wali_kelas", "guru"]);
  if (profile.role !== "admin") {
    const supabase = await createClient();
    const { data: assignedClasses, error } = await supabase
      .from("classes")
      .select("id")
      .eq("homeroom_teacher_id", user.id);
    if (error) {
      throw new Error(`Gagal memeriksa kelas binaan: ${error.message}`);
    }
    if (!assignedClasses?.length) {
      return (
        <div className="mx-auto max-w-3xl rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <h1 className="text-xl font-bold text-foreground">
            Scanner belum memiliki kelas yang ditugaskan
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Minta administrator menugaskan kelas kepada akun Anda melalui menu
            Kelas. Setelah kelas ditugaskan, scanner hanya dapat digunakan
            untuk siswa di kelas tersebut.
          </p>
        </div>
      );
    }
  }
  return <ScannerClient isAdmin={profile.role === "admin"} />;
}
