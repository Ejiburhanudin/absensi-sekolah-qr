import React from "react";
import { renderToStream } from "@react-pdf/renderer";
import { Readable } from "node:stream";
import {
  attendanceStatusLabels,
  iterateClassSummaryRows,
  iterateDailyReportRows,
  iterateMonthlyReportRows,
  type ReportFilters,
} from "@/lib/reports/queries";
import { authorizeReportExport } from "@/lib/reports/export-request";
import { ReportPdfDocument } from "@/lib/reports/pdf-document";
import type { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const result = await authorizeReportExport(request);
  if ("response" in result) return result.response;

  const { context } = result;
  const { supabase } = context;
  try {
    const table = await buildPdfTable(context.filters, supabase);
    const homeroomName =
      table.homeroomName || (await getHomeroomName(context.filters.classId, supabase));
    const widths = columnWidths(context.filters.kind, table.headers.length);
    const document = React.createElement(ReportPdfDocument, {
      schoolName: context.schoolName,
      title: reportTitle(context.filters.kind),
      period: periodLabel(context.filters),
      headers: table.headers,
      rows: table.rows,
      totals: table.totals,
      orientation: context.filters.kind === "monthly" ? "landscape" : "portrait",
      homeroomName,
      principalName: context.principalName,
      widths,
    });
    const pdfStream = await renderToStream(document);
    const token = periodToken(context.filters);
    const nodeReadable = Readable.from(
      pdfStream as AsyncIterable<Uint8Array>,
    );
    return new Response(Readable.toWeb(nodeReadable) as ReadableStream<Uint8Array>, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="laporan-${context.filters.kind}-${token}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? `Gagal membuat PDF: ${error.message}`
            : "Gagal membuat file PDF.",
      },
      { status: 500 },
    );
  }
}

async function buildPdfTable(
  filters: ReportFilters,
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const rows: string[][] = [];
  let totals: string[] | null = null;
  let homeroomName = "";

  if (filters.kind === "daily") {
    const headers = [
      "No.",
      "NIS",
      "Nama siswa",
      "Status",
      "Masuk",
      "Pulang",
      "Catatan",
    ];
    let index = 0;
    for await (const row of iterateDailyReportRows(supabase, {
      date: filters.dateFrom,
      classId: filters.classId!,
      status: filters.status,
    })) {
      index += 1;
      homeroomName ||= row.homeroom_teacher_name;
      rows.push([
        String(index),
        row.nis,
        row.student_name,
        row.attendance_status
          ? attendanceStatusLabels[row.attendance_status]
          : "Belum scan",
        formatTime(row.check_in_at),
        formatTime(row.check_out_at),
        row.note || "",
      ]);
      if (!totals) {
        totals = [
          "TOTAL",
          "",
          "",
          `H ${row.total_hadir} | T ${row.total_terlambat} | I ${row.total_izin} | S ${row.total_sakit} | A ${row.total_alpa} | Belum scan ${row.total_belum_scan}`,
          "",
          "",
          "",
        ];
      }
    }
    return { headers, rows, totals, homeroomName };
  }

  if (filters.kind === "monthly") {
    const [year, month] = filters.dateFrom.split("-").map(Number);
    const dayCount = 31;
    const headers = [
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
    for await (const row of iterateMonthlyReportRows(supabase, {
      year,
      month,
      classId: filters.classId!,
      status: filters.status,
    })) {
      homeroomName ||= row.homeroom_teacher_name;
      rows.push([
        row.student_name,
        row.nis,
        ...Array.from({ length: dayCount }, (_, index) =>
          dayCode(row.attendance_by_day, index + 1),
        ),
        String(row.hadir_count),
        String(row.terlambat_count),
        String(row.izin_count),
        String(row.sakit_count),
        String(row.alpa_count),
        `${row.attendance_percentage}%`,
      ]);
      if (!totals) {
        totals = [
          "TOTAL",
          "",
          ...Array.from({ length: dayCount }, () => ""),
          String(row.total_hadir),
          String(row.total_terlambat),
          String(row.total_izin),
          String(row.total_sakit),
          String(row.total_alpa),
          "",
        ];
      }
    }
    return { headers, rows, totals, homeroomName };
  }

  const headers = [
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
  for await (const row of iterateClassSummaryRows(supabase, {
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    classId: filters.classId,
    status: filters.status,
  })) {
    rows.push([
      row.class_name,
      row.homeroom_teacher_name,
      String(row.total_students),
      String(row.hadir_count),
      String(row.terlambat_count),
      String(row.izin_count),
      String(row.sakit_count),
      String(row.alpa_count),
      `${row.attendance_percentage}%`,
    ]);
    if (!totals) {
      totals = [
        "TOTAL",
        "",
        "",
        String(row.total_hadir),
        String(row.total_terlambat),
        String(row.total_izin),
        String(row.total_sakit),
        String(row.total_alpa),
        "",
      ];
    }
  }
  return { headers, rows, totals, homeroomName };
}

async function getHomeroomName(
  classId: string | null,
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  if (!classId) return "";
  const { data: classData, error: classError } = await supabase
    .from("classes")
    .select("homeroom_teacher_id")
    .eq("id", classId)
    .maybeSingle();
  if (classError) {
    throw new Error(`Gagal membaca wali kelas: ${classError.message}`);
  }
  if (!classData?.homeroom_teacher_id) return "";

  const { data: teacher, error: teacherError } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", classData.homeroom_teacher_id)
    .maybeSingle();
  if (teacherError) {
    throw new Error(`Gagal membaca nama wali kelas: ${teacherError.message}`);
  }
  return teacher?.full_name ?? "";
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
    : "—";
}

function columnWidths(kind: ReportFilters["kind"], count: number) {
  const weights =
    kind === "daily"
      ? [5, 10, 23, 14, 10, 10, 28]
      : kind === "monthly"
        ? [20, 7, ...Array.from({ length: count - 8 }, () => 1.5), 4, 4, 4, 4, 4, 6]
        : [13, 19, 9, 8, 10, 8, 8, 8, 9];
  const sum = weights.reduce((total, width) => total + width, 0);
  return weights.map((width) => (width / sum) * 100);
}

function reportTitle(kind: ReportFilters["kind"]) {
  if (kind === "daily") return "Laporan Harian per Kelas";
  if (kind === "monthly") return "Rekap Bulanan per Siswa";
  return "Rekap Absensi per Kelas";
}

function periodLabel(filters: ReportFilters) {
  if (filters.kind === "monthly") {
    const [year, month] = filters.dateFrom.split("-");
    return `Bulan ${month}/${year}`;
  }
  if (filters.kind === "daily") return `Tanggal ${filters.dateFrom}`;
  return `Periode ${filters.dateFrom} s.d. ${filters.dateTo}`;
}

function periodToken(filters: ReportFilters) {
  if (filters.kind === "monthly") return filters.dateFrom.slice(0, 7);
  if (filters.kind === "daily") return filters.dateFrom;
  return `${filters.dateFrom}_${filters.dateTo}`;
}
