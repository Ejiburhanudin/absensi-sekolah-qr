import { z } from "zod";
import {
  NotificationQueueTable,
  NotificationTestForm,
  type NotificationAdminRow,
} from "@/components/notification-admin";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = {
  title: "Notifikasi | Absensi Sekolah QR",
};

const statusSchema = z.enum(["all", "pending", "sent", "failed"]);

export default async function NotifikasiPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const parsedStatus = statusSchema.safeParse(params.status);
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const supabase = createAdminClient();
  let queueQuery = supabase
    .from("notification_queue")
    .select(
      "id, student_id, type, message, status, attempts, last_error, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (status !== "all") {
    queueQuery = queueQuery.eq("status", status);
  }

  const { data: queue, error: queueError } = await queueQuery;
  if (queueError) {
    throw new Error(`Gagal membaca antrean notifikasi: ${queueError.message}`);
  }

  const studentIds = [...new Set((queue ?? []).map((item) => item.student_id))];
  const studentQuery =
    studentIds.length > 0
      ? await supabase
          .from("students")
          .select("id, full_name, parent_phone")
          .in("id", studentIds)
      : { data: [], error: null };
  if (studentQuery.error) {
    throw new Error(
      `Gagal membaca data penerima: ${studentQuery.error.message}`,
    );
  }
  const students = new Map(
    (studentQuery.data ?? []).map((student) => [student.id, student]),
  );
  const rows: NotificationAdminRow[] = (queue ?? []).map((item) => {
    const student = students.get(item.student_id);
    return {
      id: item.id,
      student_name: student?.full_name ?? "Siswa tidak ditemukan",
      parent_phone: student?.parent_phone ?? null,
      type: item.type,
      message: item.message,
      status: item.status,
      attempts: item.attempts,
      last_error: item.last_error,
      created_at: item.created_at,
    };
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          PESAN SEKOLAH
        </p>
        <h1 className="text-foreground mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Antrian WhatsApp
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Pantau pengiriman pesan dan masukkan kembali notifikasi yang gagal.
        </p>
      </div>

      <section className="border-border bg-card rounded-2xl border p-4 shadow-sm sm:p-5">
        <h2 className="text-foreground font-semibold">Tes koneksi WhatsApp</h2>
        <p className="text-muted-foreground mt-1 mb-4 text-sm">
          Menggunakan Meta Cloud API dan template Utility yang sudah disetujui.
          Mode simulasi hanya mencatat pesan ke log saat{" "}
          <code>WA_MOCK=true</code>; status diterima Meta belum memastikan pesan
          sudah sampai ke perangkat tujuan.
        </p>
        <NotificationTestForm />
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-foreground text-lg font-semibold">
              Riwayat notifikasi
            </h2>
            <p className="text-muted-foreground mt-0.5 text-sm">
              Menampilkan hingga 100 pesan terbaru.
            </p>
          </div>
          <form className="flex items-center gap-2" method="get">
            <label
              className="text-muted-foreground text-sm font-medium"
              htmlFor="status-filter"
            >
              Status
            </label>
            <select
              className="border-input bg-card text-foreground focus:ring-ring/40 h-10 rounded-xl border px-3 text-sm outline-none focus:ring-2"
              defaultValue={status}
              id="status-filter"
              name="status"
            >
              <option value="all">Semua</option>
              <option value="pending">Menunggu</option>
              <option value="sent">Terkirim</option>
              <option value="failed">Gagal</option>
            </select>
            <button
              className="bg-foreground text-background h-10 rounded-xl px-4 text-sm font-semibold"
              type="submit"
            >
              Filter
            </button>
          </form>
        </div>
        <NotificationQueueTable rows={rows} />
      </section>
    </div>
  );
}
