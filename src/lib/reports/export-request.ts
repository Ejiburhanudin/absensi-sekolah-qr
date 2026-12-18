import { z } from "zod";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ReportFilters } from "@/lib/reports/queries";

const querySchema = z.object({
  type: z.enum(["daily", "monthly", "classes"]),
  date_from: z.iso.date(),
  date_to: z.union([z.iso.date(), z.literal("")]).optional(),
  class_id: z.union([z.uuid(), z.literal("")]).optional(),
  status: z
    .enum(["hadir", "terlambat", "izin", "sakit", "alpa"])
    .or(z.literal(""))
    .optional(),
});

export interface ExportContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  filters: ReportFilters;
  schoolName: string;
  principalName: string;
  userName: string;
}

export async function authorizeReportExport(
  request: Request,
): Promise<{ context: ExportContext } | { response: Response }> {
  const { user, profile, authUnavailable } =
    await getCurrentUserWithProfile();
  if (authUnavailable) {
    return {
      response: Response.json(
        { error: "Layanan login sedang terganggu. Coba lagi sebentar lagi." },
        { status: 503 },
      ),
    };
  }
  if (!user || !profile || !profile.active) {
    return {
      response: Response.json({ error: "Autentikasi diperlukan." }, { status: 401 }),
    };
  }
  if (profile.role === "guru") {
    return {
      response: Response.json(
        { error: "Guru hanya memiliki akses baca ke laporan." },
        { status: 403 },
      ),
    };
  }
  if (!["admin", "wali_kelas"].includes(profile.role)) {
    return {
      response: Response.json({ error: "Akses laporan ditolak." }, { status: 403 }),
    };
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    type: url.searchParams.get("type") ?? undefined,
    date_from: url.searchParams.get("date_from") ?? undefined,
    date_to: url.searchParams.get("date_to") ?? undefined,
    class_id: url.searchParams.get("class_id") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
  });
  if (!parsed.success) {
    return {
      response: Response.json(
        { error: "Parameter ekspor tidak valid.", details: parsed.error.issues },
        { status: 400 },
      ),
    };
  }

  const classId = parsed.data.class_id || null;
  if (
    (parsed.data.type === "daily" || parsed.data.type === "monthly") &&
    !classId
  ) {
    return {
      response: Response.json(
        { error: "Laporan ini memerlukan kelas." },
        { status: 400 },
      ),
    };
  }
  if (profile.role === "wali_kelas" && !classId) {
    return {
      response: Response.json(
        { error: "Pilih kelas binaan untuk mengekspor laporan." },
        { status: 403 },
      ),
    };
  }

  const dateTo = parsed.data.date_to || parsed.data.date_from;
  const status = parsed.data.status || null;
  const filters: ReportFilters = {
    kind: parsed.data.type,
    dateFrom: parsed.data.date_from,
    dateTo,
    classId,
    status,
  };
  const supabase = await createClient();
  const { error: scopeError } = await supabase.rpc(
    "assert_attendance_report_scope",
    { p_class_id: classId },
  );
  if (scopeError) {
    return { response: databaseErrorResponse(scopeError) };
  }

  const [periodStart, periodEnd] = getEffectivePeriod(filters);
  const { error: periodError } = await supabase.rpc(
    "assert_attendance_report_period",
    { p_start_date: periodStart, p_end_date: periodEnd },
  );
  if (periodError) {
    return { response: databaseErrorResponse(periodError) };
  }

  const { data: settings, error: settingsError } = await supabase
    .from("attendance_settings")
    .select("school_name, principal_name")
    .eq("id", true)
    .maybeSingle();
  if (settingsError) {
    return {
      response: Response.json(
        { error: `Gagal membaca identitas sekolah: ${settingsError.message}` },
        { status: 500 },
      ),
    };
  }

  return {
    context: {
      supabase,
      filters,
      schoolName: settings?.school_name || "Sekolah",
      principalName: settings?.principal_name || "Kepala Sekolah",
      userName: profile.full_name,
    },
  };
}

function getEffectivePeriod(filters: ReportFilters): [string, string] {
  if (filters.kind === "daily") {
    return [filters.dateFrom, filters.dateFrom];
  }
  if (filters.kind === "monthly") {
    const [year, month] = filters.dateFrom.split("-").map(Number);
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    return [start, end];
  }
  return [filters.dateFrom, filters.dateTo];
}

function databaseErrorResponse(error: { code?: string; message: string }) {
  const status = error.code === "42501" ? 403 : 400;
  return Response.json({ error: error.message }, { status });
}
