import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyPayload } from "@/lib/qr/server";
import { withClassScope } from "@/lib/attendance/class-scoped-scan";
import {
  checkRateLimitByKey,
  getClientAddress,
} from "@/lib/security/rate-limit";
import {
  checkRateLimit,
  getJakartaTimestamp,
  hashPayload,
  processScan,
  type ScanRepository,
} from "@/lib/attendance/scan";

const scanInputSchema = z.object({
  payload: z.string().min(1, "Payload QR wajib diisi").max(4096),
  device_label: z
    .string()
    .trim()
    .min(1, "Label perangkat wajib diisi")
    .max(100),
});

function createScanRepository(): ScanRepository {
  const supabase = createAdminClient();

  return {
    async findStudent(studentId) {
      const { data, error } = await supabase
        .from("students")
        .select(
          "id, full_name, parent_name, class_id, wa_opt_in, qr_version, active",
        )
        .eq("id", studentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async findSettings() {
      const { data, error } = await supabase
        .from("attendance_settings")
        .select(
          "clock_in_start, late_after, clock_in_end, clock_out_start, school_days, notify_on_check_in, notify_on_check_out, template_check_in, template_late, template_check_out",
        )
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async isHoliday(date) {
      const { data, error } = await supabase
        .from("holidays")
        .select("date")
        .eq("date", date)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
    async findAttendance(studentId, date) {
      const { data, error } = await supabase
        .from("attendance")
        .select("id, check_in_at, check_out_at")
        .eq("student_id", studentId)
        .eq("date", date)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async findClassName(classId) {
      const { data, error } = await supabase
        .from("classes")
        .select("name")
        .eq("id", classId)
        .maybeSingle();
      if (error) throw error;
      return data?.name ?? null;
    },
    async insertCheckIn({ studentId, date, timestamp, status }) {
      const { error } = await supabase.from("attendance").insert({
        student_id: studentId,
        date,
        check_in_at: timestamp,
        status,
        source: "qr",
      });
      if (error) throw error;
    },
    async updateCheckOut(attendanceId, timestamp) {
      const { error } = await supabase
        .from("attendance")
        .update({ check_out_at: timestamp })
        .eq("id", attendanceId);
      if (error) throw error;
    },
    async insertCheckOut({ studentId, date, timestamp }) {
      const { error } = await supabase.from("attendance").insert({
        student_id: studentId,
        date,
        check_out_at: timestamp,
        status: "hadir",
        source: "qr",
      });
      if (error) throw error;
    },
    async writeScanLog(input) {
      const { error } = await supabase.from("scan_logs").insert(input);
      if (error) throw error;
    },
    async enqueueNotification({ studentId, type, message }) {
      const { error } = await supabase.from("notification_queue").insert({
        student_id: studentId,
        type,
        message,
        status: "pending",
      });
      if (error) throw error;
    },
  };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 16_384) {
      return NextResponse.json(
        { success: false, result: "error", message: "Payload scan terlalu besar." },
        { status: 413 },
      );
    }

    let body: unknown = null;
    try {
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > 16_384) {
        return NextResponse.json(
          {
            success: false,
            result: "error",
            message: "Payload scan terlalu besar.",
          },
          { status: 413 },
        );
      }
      body = JSON.parse(rawBody);
    } catch {
      body = null;
    }
    const parsed = scanInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          result: "error",
          message: parsed.error.issues.map((issue) => issue.message).join(", "),
        },
        { status: 400 },
      );
    }

    const { user, profile, authUnavailable } =
      await getCurrentUserWithProfile();
    if (authUnavailable) {
      return NextResponse.json(
        {
          success: false,
          result: "error",
          message: "Layanan login sedang terganggu. Coba pindai kembali sebentar lagi.",
        },
        { status: 503 },
      );
    }
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          result: "error",
          message: "Silakan masuk untuk menggunakan pemindai.",
        },
        { status: 401 },
      );
    }
    if (
      !profile?.active ||
      (profile.role !== "admin" &&
        profile.role !== "wali_kelas" &&
        profile.role !== "guru")
    ) {
      return NextResponse.json(
        {
          success: false,
          result: "error",
          message: "Anda tidak memiliki akses untuk mencatat absensi QR.",
        },
        { status: 403 },
      );
    }

    const { payload, device_label: deviceLabel } = parsed.data;
    let repository = createScanRepository();
    if (profile.role !== "admin") {
      const userClient = await createClient();
      const { data: classes, error: classesError } = await userClient
        .from("classes")
        .select("id")
        .eq("homeroom_teacher_id", user.id);
      if (classesError) throw classesError;
      repository = withClassScope(
        repository,
        new Set((classes ?? []).map((classItem) => classItem.id)),
      );
    }
    const ipRateLimit = checkRateLimitByKey(
      `scan-ip:${getClientAddress(request.headers)}`,
      { limit: 30, windowMs: 60_000 },
    );
    const deviceRateLimit = checkRateLimit(deviceLabel);
    const rateLimit = !ipRateLimit.allowed ? ipRateLimit : deviceRateLimit;
    if (!rateLimit.allowed) {
      await repository.writeScanLog({
        student_id: null,
        raw_payload_hash: hashPayload(payload),
        result: "outside_hours",
        scanned_at: getJakartaTimestamp(),
        device_label: deviceLabel,
      });
      return NextResponse.json(
        {
          success: false,
          result: "rate_limited",
          message:
            ("message" in rateLimit && rateLimit.message) ||
            "Terlalu banyak permintaan dari alamat atau perangkat ini.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              "retryAfterSeconds" in rateLimit
                ? rateLimit.retryAfterSeconds
                : 5,
            ),
          },
        },
      );
    }

    const result = await processScan(
      { payload, deviceLabel },
      { repository, verifyPayload },
    );
    const status =
      result.result === "ok" || result.result === "duplicate" ? 200 : 400;

    return NextResponse.json(result, { status });
  } catch (error) {
    console.error("Scan API error:", error);
    return NextResponse.json(
      {
        success: false,
        result: "error",
        message: "Terjadi kesalahan server. Silakan coba lagi.",
      },
      { status: 500 },
    );
  }
}
