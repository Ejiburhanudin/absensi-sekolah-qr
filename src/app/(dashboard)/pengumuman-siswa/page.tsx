import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { SchoolAnnouncement } from "@/types/database";
import { getUnreadAnnouncementIds } from "@/lib/announcements/unread";
import { MarkAnnouncementsReadOnVisit } from "@/components/mark-announcements-read-on-visit";

export const metadata = {
  title: "Pengumuman & Tugas | Portal Siswa",
};

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "long",
  });
}

export default async function StudentAnnouncementsPage() {
  await requireRole(["siswa"]);
  const supabase = await createClient();
  const [
    { data: studentProfiles, error: profileError },
    { data, error },
  ] = await Promise.all([
    supabase.rpc("get_student_portal_profile"),
    supabase
      .from("school_announcements")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (profileError) {
    throw new Error(`Gagal memuat profil siswa: ${profileError.message}`);
  }
  if (error) {
    throw new Error(`Gagal memuat pengumuman sekolah: ${error.message}`);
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

  const announcements = (data ?? []) as SchoolAnnouncement[];
  const announcementIds = announcements.map((announcement) => announcement.id);
  const { data: reads, error: readsError } =
    announcementIds.length > 0
      ? await supabase
          .from("student_announcement_reads")
          .select("announcement_id")
          .eq("student_id", student.student_id)
          .in("announcement_id", announcementIds)
      : { data: [], error: null };
  if (readsError) {
    throw new Error(`Gagal memuat status baca pengumuman: ${readsError.message}`);
  }

  const unreadAnnouncementIds = getUnreadAnnouncementIds(
    announcementIds,
    (reads ?? []).map((read) => read.announcement_id),
  );
  const unreadAnnouncementSet = new Set(unreadAnnouncementIds);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <MarkAnnouncementsReadOnVisit
        announcementIds={unreadAnnouncementIds}
      />
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          PORTAL SISWA
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Pengumuman & Tugas
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Konten sekolah dan kelasmu yang sudah dipublikasikan.
        </p>
      </header>

      {announcements.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Belum ada pengumuman atau tugas untuk ditampilkan.
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((announcement) => (
            <article
              key={announcement.id}
              className={`rounded-2xl border bg-card p-5 shadow-sm sm:p-6 ${
                unreadAnnouncementSet.has(announcement.id)
                  ? "border-blue-200 ring-1 ring-blue-100"
                  : "border-border"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {announcement.kind === "task" ? "Tugas" : "Pengumuman"}
                    </p>
                    {unreadAnnouncementSet.has(announcement.id) && (
                      <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800">
                        Baru
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-foreground">
                    {announcement.title}
                  </h2>
                </div>
                {announcement.due_date && (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                    Tenggat {formatDate(announcement.due_date)}
                  </span>
                )}
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                {announcement.body}
              </p>
              <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                Dipublikasikan{" "}
                {new Intl.DateTimeFormat("id-ID", {
                  timeZone: "Asia/Jakarta",
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(announcement.created_at))}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
