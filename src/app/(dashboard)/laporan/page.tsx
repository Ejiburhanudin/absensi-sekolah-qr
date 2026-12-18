import { z } from "zod";
import { requireRole } from "@/lib/auth";
import {
  attendanceStatusLabels,
  attendanceStatusSymbols,
  loadReportRows,
  type ReportKind,
} from "@/lib/reports/queries";
import { getJakartaDateString } from "@/lib/attendance/scan";
import { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus, Database, Json } from "@/types/database";

export const metadata = {
  title: "Laporan Kehadiran | Absensi Sekolah QR",
};

type SearchParams = Record<string, string | string[] | undefined>;
type DailyRow =
  Database["public"]["Functions"]["report_daily_rows"]["Returns"][number];
type MonthlyRow =
  Database["public"]["Functions"]["report_monthly_students"]["Returns"][number];
type ClassRow =
  Database["public"]["Functions"]["report_class_summary"]["Returns"][number];

const kindSchema = z.enum(["daily", "monthly", "classes"]);
const statusSchema = z.enum(["hadir", "terlambat", "izin", "sakit", "alpa"]);
const dateSchema = z.iso.date();
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { user, profile } = await requireRole(["admin", "wali_kelas", "guru"]);
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const today = getJakartaDateString(new Date());
  const kind = kindSchema.safeParse(getParam(params, "type")).data ?? "daily";
  const monthParam = monthSchema.safeParse(getParam(params, "month")).data;
  const dateFrom =
    kind === "monthly" && monthParam
      ? `${monthParam}-01`
      : (dateSchema.safeParse(getParam(params, "date_from")).data ?? today);
  const dateTo =
    kind === "monthly"
      ? new Date(
          Date.UTC(
            Number(dateFrom.slice(0, 4)),
            Number(dateFrom.slice(5, 7)),
            0,
          ),
        )
          .toISOString()
          .slice(0, 10)
      : (dateSchema.safeParse(getParam(params, "date_to")).data ?? dateFrom);
  const statusValue = statusSchema.safeParse(getParam(params, "status"));
  const selectedStatus = statusValue.success ? statusValue.data : null;

  let classesQuery = supabase
    .from("classes")
    .select("id, name, homeroom_teacher_id")
    .order("name");
  if (profile.role !== "admin") {
    classesQuery = classesQuery.eq("homeroom_teacher_id", user.id);
  }
  const { data: classes, error: classesError } = await classesQuery;
  if (classesError) {
    throw new Error(`Gagal membaca daftar kelas: ${classesError.message}`);
  }
  const availableClasses = classes ?? [];
  const requestedClassId = getParam(params, "class_id");
  const selectedClassId =
    availableClasses.find((item) => item.id === requestedClassId)?.id ??
    (profile.role !== "admin" || kind !== "classes"
      ? availableClasses[0]?.id
      : undefined);
  const reportFilters = {
    kind,
    dateFrom,
    dateTo,
    classId: selectedClassId ?? null,
    status: selectedStatus,
  } as const;

  let dailyRows: DailyRow[] = [];
  let monthlyRows: MonthlyRow[] = [];
  let classRows: ClassRow[] = [];
  let reportError: string | null =
    profile.role !== "admin" && availableClasses.length === 0
      ? "Belum ada kelas yang ditugaskan ke akun Anda. Minta administrator mengatur penugasan pada menu Kelas."
      : null;
  try {
    if (!reportError) {
      const rows = await loadReportRows(supabase, reportFilters);
      if (kind === "daily") dailyRows = rows as DailyRow[];
      if (kind === "monthly") monthlyRows = rows as MonthlyRow[];
      if (kind === "classes") classRows = rows as ClassRow[];
    }
  } catch (error) {
    reportError =
      error instanceof Error ? error.message : "Laporan gagal dimuat.";
  }

  const exportParams = new URLSearchParams({
    type: kind,
    date_from: dateFrom,
    date_to: dateTo,
  });
  if (selectedClassId) exportParams.set("class_id", selectedClassId);
  if (selectedStatus) exportParams.set("status", selectedStatus);
  const exportEnabled =
    profile.role !== "guru" &&
    (kind === "classes" || Boolean(selectedClassId)) &&
    !reportError;

  return (
    <main className="mx-auto max-w-7xl space-y-5">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          REKAPITULASI KEHADIRAN
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Laporan
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Filter, tinjau, dan ekspor laporan absensi. Periode ekspor harus berada
          dalam satu tahun ajaran.
        </p>
      </header>

      <form
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6"
        method="get"
      >
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-muted-foreground">
            JENIS LAPORAN
          </span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
            defaultValue={kind}
            name="type"
          >
            <option value="daily">Harian per kelas</option>
            <option value="monthly">Bulanan per siswa</option>
            <option value="classes">Rekap per kelas</option>
          </select>
        </label>
        {kind === "monthly" ? (
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-muted-foreground">
              BULAN LAPORAN
            </span>
            <input
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
              defaultValue={dateFrom.slice(0, 7)}
              name="month"
              required
              type="month"
            />
          </label>
        ) : (
          <>
            <DateField label="DARI TANGGAL" name="date_from" value={dateFrom} />
            <DateField label="SAMPAI TANGGAL" name="date_to" value={dateTo} />
          </>
        )}
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-muted-foreground">
            KELAS
          </span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
            defaultValue={selectedClassId ?? ""}
            name="class_id"
          >
            {kind === "classes" && profile.role === "admin" && (
              <option value="">Semua kelas</option>
            )}
            {availableClasses.map((classItem) => (
              <option key={classItem.id} value={classItem.id}>
                {classItem.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-muted-foreground">
            STATUS
          </span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
            defaultValue={selectedStatus ?? ""}
            name="status"
          >
            <option value="">Semua status</option>
            {Object.entries(attendanceStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="h-11 self-end rounded-xl bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90"
          type="submit"
        >
          Tampilkan
        </button>
      </form>

      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">
              {reportTitle(kind)}
              {selectedClassId
                ? ` — ${availableClasses.find((item) => item.id === selectedClassId)?.name ?? ""}`
                : ""}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {kind === "monthly"
                ? `Bulan ${dateFrom.slice(0, 7)}`
                : `${dateFrom} – ${kind === "daily" ? dateFrom : dateTo}`}
              {selectedStatus ? ` · Status: ${attendanceStatusLabels[selectedStatus]}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {exportEnabled ? (
              <>
                <a
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted"
                  href={`/api/reports/export/excel?${exportParams}`}
                >
                  Ekspor Excel
                </a>
                <a
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800"
                  href={`/api/reports/export/pdf?${exportParams}`}
                >
                  Ekspor PDF
                </a>
              </>
            ) : (
              <span className="self-center text-xs text-muted-foreground">
                {profile.role === "guru"
                  ? "Guru hanya dapat melihat laporan."
                  : "Pilih kelas untuk mengaktifkan ekspor."}
              </span>
            )}
          </div>
        </div>

        {reportError ? (
          <div
            className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
            role="alert"
          >
            {reportError}
          </div>
        ) : kind === "daily" ? (
          <DailyTable rows={dailyRows} />
        ) : kind === "monthly" ? (
          <MonthlyTable rows={monthlyRows} />
        ) : (
          <ClassSummaryTable rows={classRows} />
        )}
      </section>
    </main>
  );
}

function getParam(params: SearchParams, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

function reportTitle(kind: ReportKind) {
  switch (kind) {
    case "daily":
      return "Laporan harian per kelas";
    case "monthly":
      return "Rekap bulanan per siswa";
    case "classes":
      return "Rekap per kelas";
  }
}

function DateField({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: string;
}) {
  return (
    <label className="space-y-1.5">
      <span className="block text-xs font-semibold text-muted-foreground">
        {label}
      </span>
      <input
        className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
        defaultValue={value}
        name={name}
        required
        type="date"
      />
    </label>
  );
}

function DailyTable({ rows }: { rows: DailyRow[] }) {
  if (rows.length === 0) return <EmptyReport />;
  const totals = rows[0];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] border-collapse text-left text-sm">
        <thead className="bg-muted/50 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <tr>
            <th className="px-4 py-3">No.</th>
            <th className="px-4 py-3">NIS</th>
            <th className="px-4 py-3">Nama siswa</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Masuk</th>
            <th className="px-4 py-3">Pulang</th>
            <th className="px-4 py-3">Catatan</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => (
            <tr key={row.student_id}>
              <td className="px-4 py-3 text-muted-foreground">{index + 1}</td>
              <td className="px-4 py-3 tabular-nums text-muted-foreground">{row.nis}</td>
              <td className="px-4 py-3 font-medium text-foreground">{row.student_name}</td>
              <td className="px-4 py-3">
                {row.attendance_status ? (
                  attendanceStatusLabels[row.attendance_status]
                ) : (
                  <span className="text-muted-foreground">Belum scan</span>
                )}
              </td>
              <td className="px-4 py-3 tabular-nums text-muted-foreground">
                {formatTime(row.check_in_at)}
              </td>
              <td className="px-4 py-3 tabular-nums text-muted-foreground">
                {formatTime(row.check_out_at)}
              </td>
              <td className="max-w-56 px-4 py-3 text-xs text-muted-foreground">
                {row.note || "—"}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-border bg-muted/40 font-semibold text-foreground">
          <tr>
            <td className="px-4 py-3" colSpan={3}>Total</td>
            <td className="px-4 py-3" colSpan={4}>
              H {totals.total_hadir} · T {totals.total_terlambat} · I {totals.total_izin} · S {totals.total_sakit} · A {totals.total_alpa} · Belum scan {totals.total_belum_scan}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function MonthlyTable({ rows }: { rows: MonthlyRow[] }) {
  if (rows.length === 0) return <EmptyReport />;
  const dayCount = 31;
  const totals = rows[0];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-xs">
        <thead className="bg-muted/50 font-semibold text-muted-foreground">
          <tr>
            <th className="sticky left-0 z-10 min-w-48 bg-muted/90 px-3 py-3 text-left">Nama siswa</th>
            <th className="min-w-20 px-2 py-3">NIS</th>
            {Array.from({ length: dayCount }, (_, index) => (
              <th className="w-9 px-1 py-3 text-center" key={index + 1}>
                {index + 1}
              </th>
            ))}
            <th className="px-2 py-3">H</th>
            <th className="px-2 py-3">T</th>
            <th className="px-2 py-3">I</th>
            <th className="px-2 py-3">S</th>
            <th className="px-2 py-3">A</th>
            <th className="px-2 py-3">%</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.student_id}>
              <td className="sticky left-0 z-10 bg-card px-3 py-2.5 font-medium text-foreground">
                {row.student_name}
              </td>
              <td className="px-2 py-2.5 tabular-nums text-muted-foreground">{row.nis}</td>
              {Array.from({ length: dayCount }, (_, index) => (
                <td className="px-1 py-2.5 text-center font-medium text-foreground" key={index + 1}>
                  {getDayCode(row.attendance_by_day, index + 1)}
                </td>
              ))}
              <td className="px-2 py-2.5 text-center">{row.hadir_count}</td>
              <td className="px-2 py-2.5 text-center">{row.terlambat_count}</td>
              <td className="px-2 py-2.5 text-center">{row.izin_count}</td>
              <td className="px-2 py-2.5 text-center">{row.sakit_count}</td>
              <td className="px-2 py-2.5 text-center">{row.alpa_count}</td>
              <td className="px-2 py-2.5 text-center font-semibold">{row.attendance_percentage}%</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-border bg-muted/40 font-semibold text-foreground">
          <tr>
            <td className="sticky left-0 bg-muted px-3 py-3">Total</td>
            <td className="px-2 py-3" />
            <td className="px-2 py-3 text-center" colSpan={dayCount}>
              Rekap seluruh siswa
            </td>
            <td className="px-2 py-3 text-center">{totals.total_hadir}</td>
            <td className="px-2 py-3 text-center">{totals.total_terlambat}</td>
            <td className="px-2 py-3 text-center">{totals.total_izin}</td>
            <td className="px-2 py-3 text-center">{totals.total_sakit}</td>
            <td className="px-2 py-3 text-center">{totals.total_alpa}</td>
            <td className="px-2 py-3 text-center">—</td>
          </tr>
        </tfoot>
      </table>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-xs text-muted-foreground">
        {Object.entries(attendanceStatusSymbols).map(([status, symbol]) => (
          <span key={status}>
            <strong className="text-foreground">{symbol}</strong> {attendanceStatusLabels[status as AttendanceStatus]}
          </span>
        ))}
        <span>Kosong: tidak ada catatan</span>
      </div>
    </div>
  );
}

function ClassSummaryTable({ rows }: { rows: ClassRow[] }) {
  if (rows.length === 0) return <EmptyReport />;
  const totals = rows[0];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-collapse text-left text-sm">
        <thead className="bg-muted/50 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <tr>
            <th className="px-4 py-3">Kelas</th>
            <th className="px-4 py-3">Wali kelas</th>
            <th className="px-4 py-3">Siswa</th>
            <th className="px-4 py-3">Hadir</th>
            <th className="px-4 py-3">Terlambat</th>
            <th className="px-4 py-3">Izin</th>
            <th className="px-4 py-3">Sakit</th>
            <th className="px-4 py-3">Alpa</th>
            <th className="px-4 py-3">Persentase</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.class_id}>
              <td className="px-4 py-3 font-semibold text-foreground">{row.class_name}</td>
              <td className="px-4 py-3 text-muted-foreground">{row.homeroom_teacher_name || "—"}</td>
              <td className="px-4 py-3 tabular-nums">{row.total_students}</td>
              <td className="px-4 py-3 tabular-nums">{row.hadir_count}</td>
              <td className="px-4 py-3 tabular-nums">{row.terlambat_count}</td>
              <td className="px-4 py-3 tabular-nums">{row.izin_count}</td>
              <td className="px-4 py-3 tabular-nums">{row.sakit_count}</td>
              <td className="px-4 py-3 tabular-nums">{row.alpa_count}</td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${row.attendance_percentage}%` }} />
                  </div>
                  <span className="tabular-nums">{row.attendance_percentage}%</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-border bg-muted/40 font-semibold text-foreground">
          <tr>
            <td className="px-4 py-3" colSpan={3}>Total</td>
            <td className="px-4 py-3">{totals.total_hadir}</td>
            <td className="px-4 py-3">{totals.total_terlambat}</td>
            <td className="px-4 py-3">{totals.total_izin}</td>
            <td className="px-4 py-3">{totals.total_sakit}</td>
            <td className="px-4 py-3">{totals.total_alpa}</td>
            <td className="px-4 py-3">—</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function getDayCode(value: Json, day: number): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return "";
  }
  const code = value[String(day).padStart(2, "0")];
  return typeof code === "string" ? code : "";
}

function formatTime(value: string | null) {
  return value
    ? new Date(value).toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
}

function EmptyReport() {
  return (
    <p className="p-10 text-center text-sm text-muted-foreground">
      Tidak ada data untuk filter dan periode ini.
    </p>
  );
}
