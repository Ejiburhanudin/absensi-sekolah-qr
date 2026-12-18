import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { studentCorrectionHistoryQuerySchema } from "@/types/student-correction-history";
import type { AttendanceCorrectionStatus, AttendanceStatus } from "@/types/database";

export const metadata = {
  title: "Riwayat Koreksi Absensi | Absensi Sekolah QR",
};

const PAGE_SIZE = 20;

const requestStatusLabels: Record<AttendanceCorrectionStatus, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
};

const requestStatusStyles: Record<AttendanceCorrectionStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
};

const attendanceStatusLabels: Record<AttendanceStatus, string> = {
  hadir: "Hadir",
  terlambat: "Terlambat",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
};

function formatDate(value: string) {
  return new Date(`${value}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
  });
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function StudentCorrectionHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[]; page?: string | string[] }>;
}) {
  await requireRole(["siswa"]);
  const parsedQuery = studentCorrectionHistoryQuerySchema.safeParse(
    await searchParams,
  );
  if (!parsedQuery.success) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900">
        <h1 className="font-semibold">Filter riwayat tidak valid</h1>
        <p className="mt-2 text-sm">
          {parsedQuery.error.issues[0]?.message ??
            "Periksa kembali filter yang dipilih."}
        </p>
        <Link
          href="/permintaan-saya"
          className="mt-4 inline-flex rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background"
        >
          Tampilkan semua permintaan
        </Link>
      </section>
    );
  }

  const { status, page } = parsedQuery.data;
  const supabase = await createClient();
  let query = supabase
    .from("attendance_correction_requests")
    .select(
      "id, attendance_date, original_status, requested_status, reason, status, admin_response, created_at, reviewed_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });
  if (status !== "all") query = query.eq("status", status);

  const { data: requests, count, error } = await query.range(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE - 1,
  );
  if (error) {
    throw new Error(`Gagal memuat riwayat koreksi: ${error.message}`);
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  if (page > totalPages) {
    const queryParams = new URLSearchParams();
    if (status !== "all") queryParams.set("status", status);
    if (totalPages > 1) queryParams.set("page", String(totalPages));
    const queryString = queryParams.toString();
    redirect(`/permintaan-saya${queryString ? `?${queryString}` : ""}`);
  }

  const pageHref = (pageNumber: number) => {
    const queryParams = new URLSearchParams();
    if (status !== "all") queryParams.set("status", status);
    if (pageNumber > 1) queryParams.set("page", String(pageNumber));
    const queryString = queryParams.toString();
    return `/permintaan-saya${queryString ? `?${queryString}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Riwayat Koreksi Absensi
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pantau permintaan, keputusan, dan catatan dari administrator.
        </p>
      </header>

      <form
        action="/permintaan-saya"
        method="get"
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-end"
      >
        <label className="flex-1 text-sm font-medium text-foreground">
          Status permintaan
          <select
            name="status"
            defaultValue={status}
            className="mt-1 block h-10 w-full rounded-lg border border-input bg-background px-3 sm:max-w-xs"
          >
            <option value="all">Semua status</option>
            <option value="pending">Menunggu</option>
            <option value="approved">Disetujui</option>
            <option value="rejected">Ditolak</option>
          </select>
        </label>
        <button
          type="submit"
          className="h-10 rounded-lg bg-foreground px-4 text-sm font-semibold text-background"
        >
          Terapkan filter
        </button>
        <Link
          href="/permintaan-saya"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          Hapus filter
        </Link>
      </form>

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold text-foreground">
            {totalCount} permintaan
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Halaman {page} dari {totalPages}
          </p>
        </div>
        {requests.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Belum ada permintaan dengan status tersebut.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {requests.map((request) => (
              <li key={request.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Absensi {formatDate(request.attendance_date)}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {attendanceStatusLabels[request.original_status]} →{" "}
                      {attendanceStatusLabels[request.requested_status]}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${requestStatusStyles[request.status]}`}
                  >
                    {requestStatusLabels[request.status]}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-foreground">
                  <span className="font-semibold">Alasan: </span>
                  {request.reason}
                </p>
                {request.admin_response && (
                  <p className="whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm text-foreground">
                    <span className="font-semibold">Catatan admin: </span>
                    {request.admin_response}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Diajukan {formatDateTime(request.created_at)}
                  {request.reviewed_at
                    ? ` · Ditinjau ${formatDateTime(request.reviewed_at)}`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <nav
            aria-label="Halaman riwayat koreksi"
            className="flex items-center justify-between border-t border-border px-5 py-4"
          >
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
              >
                Sebelumnya
              </Link>
            ) : (
              <span />
            )}
            {page < totalPages && (
              <Link
                href={pageHref(page + 1)}
                className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
              >
                Berikutnya
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
