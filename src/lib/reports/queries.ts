import type { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus, Database } from "@/types/database";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type DailyReportRow =
  Database["public"]["Functions"]["report_daily_rows"]["Returns"][number];
type MonthlyReportRow =
  Database["public"]["Functions"]["report_monthly_students"]["Returns"][number];
type ClassSummaryRow =
  Database["public"]["Functions"]["report_class_summary"]["Returns"][number];

export type ReportKind = "daily" | "monthly" | "classes";

export interface ReportFilters {
  kind: ReportKind;
  dateFrom: string;
  dateTo: string;
  classId: string | null;
  status: AttendanceStatus | null;
}

export interface DailyReportFilters {
  date: string;
  classId: string;
  status: AttendanceStatus | null;
}

export interface MonthlyReportFilters {
  year: number;
  month: number;
  classId: string;
  status: AttendanceStatus | null;
}

export interface ClassSummaryFilters {
  dateFrom: string;
  dateTo: string;
  classId: string | null;
  status: AttendanceStatus | null;
}

const PAGE_SIZE = 500;

export function iterateDailyReportRows(
  supabase: SupabaseClient,
  filters: DailyReportFilters,
) {
  return paginate<DailyReportRow>((offset) =>
    supabase
      .rpc("report_daily_rows", {
        p_date: filters.date,
        p_class_id: filters.classId,
        p_status: filters.status,
      })
      .range(offset, offset + PAGE_SIZE - 1),
  );
}

export function iterateMonthlyReportRows(
  supabase: SupabaseClient,
  filters: MonthlyReportFilters,
) {
  return paginate<MonthlyReportRow>((offset) =>
    supabase
      .rpc("report_monthly_students", {
        p_year: filters.year,
        p_month: filters.month,
        p_class_id: filters.classId,
        p_status: filters.status,
      })
      .range(offset, offset + PAGE_SIZE - 1),
  );
}

export function iterateClassSummaryRows(
  supabase: SupabaseClient,
  filters: ClassSummaryFilters,
) {
  return paginate<ClassSummaryRow>((offset) =>
    supabase
      .rpc("report_class_summary", {
        p_start_date: filters.dateFrom,
        p_end_date: filters.dateTo,
        p_class_id: filters.classId,
        p_status: filters.status,
      })
      .range(offset, offset + PAGE_SIZE - 1),
  );
}

async function* paginate<T>(
  getPage: (
    offset: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): AsyncGenerator<T> {
  let offset = 0;
  while (true) {
    const { data, error } = await getPage(offset);
    if (error) {
      throw new Error(`Gagal membaca data laporan: ${error.message}`);
    }

    const rows = data ?? [];
    for (const row of rows) {
      yield row;
    }
    if (rows.length < PAGE_SIZE) {
      return;
    }
    offset += PAGE_SIZE;
  }
}

export async function loadReportRows(
  supabase: SupabaseClient,
  filters: ReportFilters,
) {
  if (filters.kind === "daily") {
    if (!filters.classId) {
      throw new Error("Pilih kelas untuk laporan harian.");
    }
    const rows: DailyReportRow[] = [];
    for await (const row of iterateDailyReportRows(supabase, {
      date: filters.dateFrom,
      classId: filters.classId,
      status: filters.status,
    })) {
      rows.push(row);
    }
    return rows;
  }

  if (filters.kind === "monthly") {
    if (!filters.classId) {
      throw new Error("Pilih kelas untuk laporan bulanan.");
    }
    const [year, month] = filters.dateFrom.split("-").map(Number);
    const rows: MonthlyReportRow[] = [];
    for await (const row of iterateMonthlyReportRows(supabase, {
      year,
      month,
      classId: filters.classId,
      status: filters.status,
    })) {
      rows.push(row);
    }
    return rows;
  }

  const rows: ClassSummaryRow[] = [];
  for await (const row of iterateClassSummaryRows(supabase, {
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    classId: filters.classId,
    status: filters.status,
  })) {
    rows.push(row);
  }
  return rows;
}

export const attendanceStatusLabels: Record<AttendanceStatus, string> = {
  hadir: "Hadir",
  terlambat: "Terlambat",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
};

export const attendanceStatusSymbols: Record<AttendanceStatus, string> = {
  hadir: "H",
  terlambat: "T",
  izin: "I",
  sakit: "S",
  alpa: "A",
};
