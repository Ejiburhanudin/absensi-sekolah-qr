import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ScanResult } from "@/types/database";

export const dynamic = "force-dynamic";
export const metadata = { title: "Monitoring QR | Absensi Sekolah QR" };

const pageSize = 25;
const filterSchema = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    result: z
      .enum([
        "all",
        "ok",
        "duplicate",
        "invalid_signature",
        "unknown_student",
        "outside_hours",
      ])
      .optional(),
    device: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).optional(),
  })
  .refine(
    (filters) => !filters.from || !filters.to || filters.from <= filters.to,
    { path: ["to"], message: "Rentang tanggal tidak valid." },
  );

type SearchParams = Record<string, string | string[] | undefined>;
type ScanLog = {
  id: string;
  student_id: string | null;
  result: ScanResult;
  scanned_at: string;
  device_label: string | null;
  is_offline: boolean;
  client_timestamp: string | null;
  is_suspicious: boolean;
};

const resultLabels: Record<ScanResult, string> = {
  ok: "Berhasil",
  duplicate: "Duplikat",
  invalid_signature: "QR tidak valid",
  unknown_student: "Siswa tidak dikenal",
  outside_hours: "Di luar jam",
};

const resultStyles: Record<ScanResult, string> = {
  ok: "bg-emerald-100 text-emerald-800",
  duplicate: "bg-amber-100 text-amber-800",
  invalid_signature: "bg-red-100 text-red-800",
  unknown_student: "bg-red-100 text-red-800",
  outside_hours: "bg-slate-100 text-slate-700",
};

function getParam(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

function pageHref(
  filters: Record<string, string>,
  page: number,
): string {
  const params = new URLSearchParams(filters);
  params.set("page", String(page));
  return `/monitoring-scan?${params.toString()}`;
}

function getDateBoundary(date: string, nextDay = false): string {
  const boundary = new Date(`${date}T00:00:00+07:00`);
  if (nextDay) boundary.setUTCDate(boundary.getUTCDate() + 1);
  return boundary.toISOString();
}

export default async function ScanMonitoringPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const parsed = filterSchema.safeParse({
    from: getParam(params, "from"),
    to: getParam(params, "to"),
    result: getParam(params, "result"),
    device: getParam(params, "device"),
    page: getParam(params, "page"),
  });
  const filters = parsed.success
    ? parsed.data
    : { result: "all" as const, page: 1 };
  const page = filters.page ?? 1;
  const supabase = await createClient();

  let request = supabase
    .from("scan_logs")
    .select(
      "id, student_id, result, scanned_at, device_label, is_offline, client_timestamp, is_suspicious",
      { count: "exact" },
    )
    .order("scanned_at", { ascending: false });

  if (filters.from) {
    request = request.gte("scanned_at", getDateBoundary(filters.from));
  }
  if (filters.to) {
    request = request.lt("scanned_at", getDateBoundary(filters.to, true));
  }
  if (filters.result && filters.result !== "all") {
    request = request.eq("result", filters.result);
  }
  if (filters.device) {
    request = request.eq("device_label", filters.device);
  }

  const { data: scanRows, error: scanError, count } = await request.range(
    (page - 1) * pageSize,
    page * pageSize - 1,
  );
  if (scanError) {
    throw new Error(`Gagal membaca log scan QR: ${scanError.message}`);
  }

  const scans = (scanRows ?? []) as ScanLog[];
  const studentIds = [
    ...new Set(
      scans.flatMap((scan) => (scan.student_id ? [scan.student_id] : [])),
    ),
  ];
  const { data: students, error: studentsError } =
    studentIds.length > 0
      ? await supabase
          .from("students")
          .select("id, full_name, nis, class_id")
          .in("id", studentIds)
      : { data: [], error: null };
  if (studentsError) {
    throw new Error(`Gagal membaca identitas siswa pada log scan: ${studentsError.message}`);
  }

  const classIds = [...new Set((students ?? []).map((student) => student.class_id))];
  const { data: classes, error: classesError } =
    classIds.length > 0
      ? await supabase.from("classes").select("id, name").in("id", classIds)
      : { data: [], error: null };
  if (classesError) {
    throw new Error(`Gagal membaca kelas pada log scan: ${classesError.message}`);
  }

  const studentById = new Map((students ?? []).map((student) => [student.id, student]));
  const classNameById = new Map((classes ?? []).map((classItem) => [classItem.id, classItem.name]));
  const totalCount = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const preservedFilters: Record<string, string> = {};
  if (filters.from) preservedFilters.from = filters.from;
  if (filters.to) preservedFilters.to = filters.to;
  if (filters.result) preservedFilters.result = filters.result;
  if (filters.device) preservedFilters.device = filters.device;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          ADMINISTRASI
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Monitoring scan QR
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pantau hasil scan berhasil, duplikat, QR tidak valid, dan scan di luar
          jam. Payload QR mentah tidak ditampilkan atau disimpan.
        </p>
      </header>

      <form
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
        method="get"
      >
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">
            DARI TANGGAL
          </span>
          <input
            className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
            defaultValue={filters.from}
            name="from"
            type="date"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">
            SAMPAI TANGGAL
          </span>
          <input
            className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
            defaultValue={filters.to}
            name="to"
            type="date"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">
            HASIL SCAN
          </span>
          <select
            className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
            defaultValue={filters.result ?? "all"}
            name="result"
          >
            <option value="all">Semua hasil</option>
            {Object.entries(resultLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">
            LABEL PERANGKAT
          </span>
          <input
            className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
            defaultValue={filters.device}
            maxLength={80}
            name="device"
            placeholder="Semua perangkat"
          />
        </label>
        <div className="flex items-end">
          <button
            className="h-10 w-full rounded-lg bg-foreground px-4 text-sm font-semibold text-background"
            type="submit"
          >
            Terapkan filter
          </button>
        </div>
      </form>

      <p className="text-sm text-muted-foreground">
        {totalCount.toLocaleString("id-ID")} scan · halaman {page} dari{" "}
        {pageCount}
      </p>

      {scans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Tidak ada scan QR pada filter ini.
        </div>
      ) : (
        <section className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Waktu scan (WIB)</th>
                <th className="px-4 py-3">Siswa</th>
                <th className="px-4 py-3">Hasil</th>
                <th className="px-4 py-3">Perangkat</th>
                <th className="px-4 py-3">Sumber</th>
                <th className="px-4 py-3">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {scans.map((scan) => {
                const student = scan.student_id
                  ? studentById.get(scan.student_id)
                  : undefined;
                return (
                  <tr key={scan.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {new Date(scan.scanned_at).toLocaleString("id-ID", {
                        timeZone: "Asia/Jakarta",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      {student ? (
                        <>
                          <p className="font-medium text-foreground">
                            {student.full_name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            NIS {student.nis} · Kelas{" "}
                            {classNameById.get(student.class_id) ?? "—"}
                          </p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">
                          Tidak teridentifikasi
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${resultStyles[scan.result]}`}
                      >
                        {resultLabels[scan.result]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {scan.device_label || "Tidak berlabel"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {scan.is_offline ? "Offline tersinkron" : "Online"}
                    </td>
                    <td className="px-4 py-3">
                      {scan.is_suspicious ? (
                        <span className="font-semibold text-red-700">
                          Waktu mencurigakan
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <nav
        aria-label="Paginasi monitoring scan"
        className="flex items-center justify-between gap-3"
      >
        <a
          aria-disabled={page <= 1}
          className={`rounded-lg border border-border px-4 py-2 text-sm font-medium ${page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`}
          href={pageHref(preservedFilters, Math.max(1, page - 1))}
        >
          Sebelumnya
        </a>
        <a
          aria-disabled={page >= pageCount}
          className={`rounded-lg border border-border px-4 py-2 text-sm font-medium ${page >= pageCount ? "pointer-events-none opacity-50" : "hover:bg-muted"}`}
          href={pageHref(preservedFilters, Math.min(pageCount, page + 1))}
        >
          Berikutnya
        </a>
      </nav>
    </div>
  );
}
