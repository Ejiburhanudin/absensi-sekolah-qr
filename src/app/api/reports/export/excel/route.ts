import ExcelJS from "exceljs";
import { PassThrough, Readable } from "node:stream";
import { attendanceStatusLabels } from "@/lib/reports/queries";
import {
  iterateClassSummaryRows,
  iterateDailyReportRows,
  iterateMonthlyReportRows,
  type ReportFilters,
} from "@/lib/reports/queries";
import { authorizeReportExport } from "@/lib/reports/export-request";
import type { Json } from "@/types/database";

export const runtime = "nodejs";

interface PreparedRow {
  values: (string | number)[];
  totals: (string | number)[];
}

export async function GET(request: Request) {
  const result = await authorizeReportExport(request);
  if ("response" in result) return result.response;

  const { context } = result;
  const headers = getHeaders(context.filters);
  const widths = headers.map((header) => Math.min(36, Math.max(8, header.length + 2)));
  let totals: (string | number)[] | null = null;
  let rowCount = 0;

  for await (const row of iterateRows(context.filters, context.supabase)) {
    rowCount += 1;
    if (!totals) totals = row.totals;
    row.values.forEach((value, index) => {
      widths[index] = Math.min(
        36,
        Math.max(widths[index] ?? 8, String(value).length + 2),
      );
    });
    row.totals.forEach((value, index) => {
      widths[index] = Math.min(
        36,
        Math.max(widths[index] ?? 8, String(value).length + 2),
      );
    });
  }

  const output = new PassThrough();
  const body = Readable.toWeb(output) as ReadableStream<Uint8Array>;
  const fileName = `laporan-${context.filters.kind}-${getPeriodToken(context.filters)}.xlsx`;
  void writeWorkbook({
    output,
    filters: context.filters,
    headers,
    widths,
    totals,
    rowCount,
    schoolName: context.schoolName,
    supabase: context.supabase,
  }).catch((error: unknown) => {
    output.destroy(
      error instanceof Error ? error : new Error("Gagal membuat file Excel."),
    );
  });

  return new Response(body, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

async function writeWorkbook({
  output,
  filters,
  headers,
  widths,
  totals,
  rowCount,
  schoolName,
  supabase,
}: {
  output: PassThrough;
  filters: ReportFilters;
  headers: string[];
  widths: number[];
  totals: (string | number)[] | null;
  rowCount: number;
  schoolName: string;
  supabase: Awaited<
    ReturnType<typeof import("@/lib/supabase/server").createClient>
  >;
}) {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: true,
  });
  workbook.creator = schoolName;
  workbook.subject = "Laporan kehadiran";
  workbook.title = "Laporan Kehadiran";
  const worksheet = workbook.addWorksheet("Laporan");
  worksheet.columns = widths.map((width, index) => ({
    key: `column_${index + 1}`,
    width,
  }));
  worksheet.views = [{ state: "frozen", ySplit: 4 }];

  const schoolRow = worksheet.addRow([schoolName]);
  schoolRow.font = { bold: true, size: 16, color: { argb: "FF1E3A8A" } };
  schoolRow.commit();
  const titleRow = worksheet.addRow([reportTitle(filters.kind)]);
  titleRow.font = { bold: true, size: 13 };
  titleRow.commit();
  const periodRow = worksheet.addRow([periodLabel(filters)]);
  periodRow.font = { italic: true, color: { argb: "FF52525B" } };
  periodRow.commit();

  const headerRow = worksheet.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1D4ED8" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });
  headerRow.commit();
  worksheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: headers.length },
  };

  for await (const row of iterateRows(filters, supabase)) {
    worksheet.addRow(row.values).commit();
  }
  if (totals) {
    const totalRow = worksheet.addRow(totals);
    totalRow.font = { bold: true };
    totalRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFEFF6FF" },
      };
    });
    totalRow.commit();
  } else if (rowCount === 0) {
    worksheet.addRow(["Tidak ada data untuk filter ini."]).commit();
  }

  await workbook.commit();
}

async function* iterateRows(
  filters: ReportFilters,
  supabase: Awaited<
    ReturnType<typeof import("@/lib/supabase/server").createClient>
  >,
): AsyncGenerator<PreparedRow> {
  if (filters.kind === "daily") {
    if (!filters.classId) throw new Error("Pilih kelas untuk laporan harian.");
    let index = 0;
    for await (const row of iterateDailyReportRows(supabase, {
      date: filters.dateFrom,
      classId: filters.classId,
      status: filters.status,
    })) {
      index += 1;
      const summary =
        index === 1
          ? `H ${row.total_hadir} | T ${row.total_terlambat} | I ${row.total_izin} | S ${row.total_sakit} | A ${row.total_alpa} | Belum scan ${row.total_belum_scan}`
          : "";
      yield {
        values: [
          index,
          row.nis,
          row.student_name,
          row.attendance_status
            ? attendanceStatusLabels[row.attendance_status]
            : "Belum scan",
          formatTime(row.check_in_at),
          formatTime(row.check_out_at),
          row.note || "",
        ],
        totals: ["TOTAL", "", "", summary, "", "", ""],
      };
    }
    return;
  }

  if (filters.kind === "monthly") {
    if (!filters.classId) throw new Error("Pilih kelas untuk laporan bulanan.");
    const [year, month] = filters.dateFrom.split("-").map(Number);
    const daysInMonth = 31;
    for await (const row of iterateMonthlyReportRows(supabase, {
      year,
      month,
      classId: filters.classId,
      status: filters.status,
    })) {
      yield {
        values: [
          row.student_name,
          row.nis,
          ...Array.from({ length: daysInMonth }, (_, index) =>
            dayCode(row.attendance_by_day, index + 1),
          ),
          row.hadir_count,
          row.terlambat_count,
          row.izin_count,
          row.sakit_count,
          row.alpa_count,
          `${row.attendance_percentage}%`,
        ],
        totals: [
          "TOTAL",
          "",
          ...Array.from({ length: daysInMonth }, () => ""),
          row.total_hadir,
          row.total_terlambat,
          row.total_izin,
          row.total_sakit,
          row.total_alpa,
          "",
        ],
      };
    }
    return;
  }

  for await (const row of iterateClassSummaryRows(supabase, {
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    classId: filters.classId,
    status: filters.status,
  })) {
    yield {
      values: [
        row.class_name,
        row.homeroom_teacher_name || "—",
        row.total_students,
        row.hadir_count,
        row.terlambat_count,
        row.izin_count,
        row.sakit_count,
        row.alpa_count,
        `${row.attendance_percentage}%`,
      ],
      totals: [
        "TOTAL",
        "",
        "",
        row.total_hadir,
        row.total_terlambat,
        row.total_izin,
        row.total_sakit,
        row.total_alpa,
        "",
      ],
    };
  }
}

function getHeaders(filters: ReportFilters) {
  if (filters.kind === "daily") {
    return ["No.", "NIS", "Nama siswa", "Status", "Masuk", "Pulang", "Catatan"];
  }
  if (filters.kind === "monthly") {
    const dayCount = 31;
    return [
      "Nama siswa",
      "NIS",
      ...Array.from({ length: dayCount }, (_, index) => String(index + 1)),
      "H",
      "T",
      "I",
      "S",
      "A",
      "%",
    ];
  }
  return [
    "Kelas",
    "Wali kelas",
    "Total siswa",
    "Hadir",
    "Terlambat",
    "Izin",
    "Sakit",
    "Alpa",
    "Persentase",
  ];
}

function dayCode(value: Json, day: number) {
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
    : "";
}

function reportTitle(kind: ReportFilters["kind"]) {
  if (kind === "daily") return "Laporan harian per kelas";
  if (kind === "monthly") return "Rekap bulanan per siswa";
  return "Rekap absensi per kelas";
}

function periodLabel(filters: ReportFilters) {
  if (filters.kind === "monthly") return `Bulan ${filters.dateFrom.slice(0, 7)}`;
  if (filters.kind === "daily") return `Tanggal ${filters.dateFrom}`;
  return `Periode ${filters.dateFrom} s.d. ${filters.dateTo}`;
}

function getPeriodToken(filters: ReportFilters) {
  if (filters.kind === "monthly") return filters.dateFrom.slice(0, 7);
  if (filters.kind === "daily") return filters.dateFrom;
  return `${filters.dateFrom}_${filters.dateTo}`;
}
