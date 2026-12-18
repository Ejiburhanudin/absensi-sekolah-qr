import { SchoolAnnouncementAdmin } from "@/components/school-announcement-admin";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Class, SchoolAnnouncement } from "@/types/database";

export const metadata = {
  title: "Pengumuman & Tugas | Absensi Sekolah QR",
};

export default async function SchoolAnnouncementsAdminPage() {
  const { user, profile } = await requireRole(["admin", "guru", "wali_kelas"]);
  const canManageAll = profile.role === "admin";
  const supabase = await createClient();
  let classesQuery = supabase
    .from("classes")
    .select("*")
    .order("grade", { ascending: true })
    .order("name", { ascending: true });
  if (!canManageAll) {
    classesQuery = classesQuery.eq("homeroom_teacher_id", user.id);
  }

  const [
    { data: announcementRows, error: announcementsError },
    { data: classRows, error: classesError },
  ] = await Promise.all([
    supabase
      .from("school_announcements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    classesQuery,
  ]);

  if (announcementsError) {
    throw new Error(
      `Gagal memuat pengumuman dan tugas: ${announcementsError.message}`,
    );
  }
  if (classesError) {
    throw new Error(`Gagal memuat daftar kelas: ${classesError.message}`);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          KONTEN SEKOLAH
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Pengumuman & Tugas
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {canManageAll
            ? "Buat konten untuk seluruh sekolah atau batasi ke kelas tertentu."
            : "Buat dan kelola pengumuman atau tugas untuk kelas yang Anda ajar."}
        </p>
      </header>
      <SchoolAnnouncementAdmin
        announcements={(announcementRows ?? []) as SchoolAnnouncement[]}
        classes={(classRows ?? []) as Class[]}
        canManageAll={canManageAll}
        currentUserId={user.id}
      />
    </div>
  );
}
