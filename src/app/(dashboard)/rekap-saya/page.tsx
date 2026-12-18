import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudentPrintButton } from "@/components/student-print-button";
import { summarizeStudentAttendance } from "@/lib/attendance/student-summary";
import { studentAttendanceFilterSchema } from "@/types/student-attendance-filter";
import type { Attendance, AttendanceStatus } from "@/types/database";

export const metadata = {
  title: "Rekap Absensi Saya | Absensi Sekolah QR",
};

const statusLabels: Record<AttendanceStatus, string> = {
  hadir: "Hadir",
  terlambat: "Terlambat",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
};

const statusStyles: Record<AttendanceStatus, string> = {
  hadir: "bg-emerald-100 text-emerald-800",
  terlambat: "bg-amber-100 text-amber-800",
  izin: "bg-sky-100 text-sky-800",
  sakit: "bg-violet-100 text-violet-800",
  alpa: "bg-red-100 text-red-800",
};

type StudentAttendanceRow = Pick<
  Attendance,
  "id" | "date" | "status" | "check_in_at" | "check_out_at"
>;

const PAGE_SIZE = 500;

export default async function StudentAttendanceSummaryPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[] }>;
}) {
  await requireRole(["siswa"]);
  const params = await searchParams;
  const parsedFilters = studentAttendanceFilterSchema.safeParse(params);
  const supabase = await createClient();
  const { data: studentProfiles, error: profileError } = await supabase.rpc(
    "get_student_portal_profile",
  );
  if (profileError) {
    throw new Error(`Gagal memuat profil siswa: ${profileError.message}`);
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

  const records: StudentAttendanceRow[] = [];
  if (parsedFilters.success) {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      let query = supabase
        .from("attendance")
        .select("id, date, status, check_in_at, check_out_at")
        .eq("student_id", student.student_id);
      if (parsedFilters.data.from) {
        query = query.gte("date", parsedFilters.data.from);
      }
      if (parsedFilters.data.to) {
        query = query.lte("date", parsedFilters.data.to);
      }
      const { data, error } = await query
        .order("date", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) {
        throw new Error(`Gagal memuat rekap absensi: ${error.message}`);
      }

      const batch = data ?? [];
      records.push(...batch);
      if (batch.length < PAGE_SIZE) break;
    }
  }

  const summary = summarizeStudentAttendance(
    records.map((record) => record.status),
  );
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "long",
    }).format(new Date(`${date}T12:00:00+07:00`));
  const formatTime = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(value))
      : "-";
  const rangeLabel = !parsedFilters.success
    ? "Filter tanggal tidak valid"
    : parsedFilters.data.from || parsedFilters.data.to
      ? `${parsedFilters.data.from ? formatDate(parsedFilters.data.from) : "Awal"} – ${parsedFilters.data.to ? formatDate(parsedFilters.data.to) : "Sekarang"}`
      : "Seluruh catatan absensi yang tersedia";

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>
        {parsedFilters.success && <StudentPrintButton />}
      </div>

      <form
        action="/rekap-saya"
        method="get"
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm print:hidden sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
      >
        <div>
          <label
            htmlFor="attendance-from"
            className="block text-sm font-medium text-foreground"
          >
            Dari tanggal
          </label>
          <input
            id="attendance-from"
            name="from"
            type="date"
            defaultValue={typeof params.from === "string" ? params.from : ""}
            className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="attendance-to"
            className="block text-sm font-medium text-foreground"
          >
            Sampai tanggal
          </label>
          <input
            id="attendance-to"
            name="to"
            type="date"
            defaultValue={typeof params.to === "string" ? params.to : ""}
            className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
          />
        </div>
        <button
          type="submit"
          className="h-10 rounded-lg bg-foreground px-4 text-sm font-semibold text-background"
        >
          Terapkan
        </button>
        <Link
          href="/rekap-saya"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          Semua tanggal
        </Link>
      </form>

      <article className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm print:space-y-4 print:border-0 print:bg-white print:p-0 print:text-black print:shadow-none sm:p-7">
        <header className="border-b border-border pb-4 print:border-black">
          <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground uppercase print:text-black">
            Portal siswa
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground print:text-black">
            Rekap Absensi
          </h1>
          <p className="mt-2 text-sm text-muted-foreground print:text-black">
            {student.full_name} · NIS {student.nis} · Kelas {student.class_name}
          </p>
          <p className="mt-1 text-xs text-muted-foreground print:text-black">
            Periode: {rangeLabel} · Dicetak{" "}
            {new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "long",
            }).format(new Date())}
          </p>
        </header>

        {!parsedFilters.success && (
          <p
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 print:hidden"
            role="alert"
          >
            {parsedFilters.error.issues[0]?.message ??
              "Rentang tanggal tidak valid."}
          </p>
        )}

        {parsedFilters.success && (
          <>
        <section>
          <h2 className="font-semibold text-foreground print:text-black">
            Ringkasan kehadiran
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5">
            {(
              [
                ["hadir", "Hadir"],
                ["terlambat", "Terlambat"],
                ["izin", "Izin"],
                ["sakit", "Sakit"],
                ["alpa", "Alpa"],
              ] as const
            ).map(([status, label]) => (
              <div
                key={status}
                className="rounded-lg border border-border p-3 print:border-gray-400 print:p-2"
              >
                <p className="text-xs text-muted-foreground print:text-black">
                  {label}
                </p>
                <p className="mt-1 text-xl font-bold text-foreground print:text-black">
                  {summary.counts[status]}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground print:text-black">
            Tingkat kehadiran tercatat:{" "}
            <strong className="text-foreground print:text-black">
              {summary.attendanceRate}%
            </strong>{" "}
            ({summary.present} hadir/terlambat dari {summary.total} catatan)
          </p>
        </section>

        <section>
          <h2 className="mb-3 font-semibold text-foreground print:text-black">
            Riwayat absensi ({records.length} catatan)
          </h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[600px] text-left text-sm print:min-w-0">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase text-muted-foreground print:border-black print:bg-white print:text-black">
                <tr>
                  <th className="px-3 py-2">Tanggal</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Masuk</th>
                  <th className="px-3 py-2">Pulang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border print:divide-gray-300">
                {records.map((record) => (
                  <tr key={record.id} className="break-inside-avoid">
                    <td className="whitespace-nowrap px-3 py-2 print:whitespace-normal">
                      {formatDate(record.date)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold print:rounded-none print:bg-white print:p-0 print:text-black ${statusStyles[record.status]}`}
                      >
                        {statusLabels[record.status]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {formatTime(record.check_in_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {formatTime(record.check_out_at)}
                    </td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-3 py-8 text-center text-muted-foreground print:text-black"
                    >
                      Belum ada catatan absensi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
          </>
        )}
      </article>
    </div>
  );
}
