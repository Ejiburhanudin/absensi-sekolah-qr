import Link from "next/link";
import { markStudentNotificationReadAction } from "@/app/actions/student-portal";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { StudentNotification } from "@/types/database";

export const metadata = {
  title: "Notifikasi | Portal Siswa",
};

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "long",
  });
}

function formatTimestamp(timestamp: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

export default async function StudentNotificationsPage() {
  await requireRole(["siswa"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(`Gagal memuat notifikasi siswa: ${error.message}`);
  }

  const notifications = (data ?? []) as StudentNotification[];
  const unreadCount = notifications.filter((item) => !item.read_at).length;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          PORTAL SISWA
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Notifikasi
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {unreadCount} belum dibaca. Notifikasi tetap tersimpan sampai kamu
          menandainya sudah dibaca.
        </p>
      </header>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Belum ada notifikasi keputusan koreksi absensi.
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((notification) => (
            <article
              key={notification.id}
              className={`rounded-2xl border bg-card p-5 shadow-sm ${
                notification.read_at
                  ? "border-border"
                  : "border-blue-200 ring-1 ring-blue-100"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-foreground">
                      {notification.title}
                    </h2>
                    {!notification.read_at && (
                      <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800">
                        Baru
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Absensi {formatDate(notification.attendance_date)} ·{" "}
                    {formatTimestamp(notification.created_at)}
                  </p>
                </div>
                <Link
                  href="/permintaan-saya"
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Lihat riwayat koreksi
                </Link>
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {notification.body}
              </p>
              {!notification.read_at && (
                <form action={markStudentNotificationReadAction} className="mt-4">
                  <input
                    type="hidden"
                    name="notification_id"
                    value={notification.id}
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-input px-3.5 py-2 text-sm font-semibold text-foreground hover:bg-muted"
                  >
                    Tandai sudah dibaca
                  </button>
                </form>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
