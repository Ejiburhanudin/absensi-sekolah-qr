import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserWithProfile } from "@/lib/auth";
import {
  createOfflineScanRepository,
  type ScanReviewItem,
} from "@/lib/attendance/supabase";
import { createClient } from "@/lib/supabase/server";
import {
  getJakartaTimestamp,
  hashPayload,
  isSuspiciousOfflineTimestamp,
  processScan,
  type ScanProcessResult,
} from "@/lib/attendance/scan";
import { withClassScope } from "@/lib/attendance/class-scoped-scan";
import { verifyPayload } from "@/lib/qr/server";
import {
  checkRateLimitByKey,
  getClientAddress,
} from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const offlineScanSchema = z.object({
  payload: z.string().min(1).max(4096),
  device_label: z.string().trim().min(1).max(100),
  client_timestamp: z.string().datetime({ offset: true }),
  idempotency_key: z.uuid(),
});

const batchInputSchema = z.object({
  scans: z.array(offlineScanSchema).min(1).max(20),
});

const MAX_BODY_BYTES = 128 * 1024;
type BatchItem = z.infer<typeof offlineScanSchema>;
type BatchResult = {
  idempotency_key: string;
  success: boolean;
  result: string;
  message: string;
  data?: ScanProcessResult["data"];
  idempotent?: boolean;
};

function responseFromExisting(
  item: BatchItem,
  existing: {
    result:
      | "ok"
      | "duplicate"
      | "invalid_signature"
      | "unknown_student"
      | "outside_hours";
    is_suspicious: boolean;
  },
): BatchResult {
  const result = existing.is_suspicious ? "suspicious" : existing.result;
  return {
    idempotency_key: item.idempotency_key,
    success: result === "ok",
    result,
    message: "Scan ini sudah pernah diproses.",
    idempotent: true,
  };
}

export async function GET(): Promise<NextResponse> {
  try {
    const { user, profile, authUnavailable } =
      await getCurrentUserWithProfile();
    if (authUnavailable) {
      return NextResponse.json(
        { message: "Layanan login sedang terganggu. Coba lagi sebentar lagi." },
        { status: 503 },
      );
    }
    if (!user || !profile?.active) {
      return NextResponse.json({ message: "Silakan masuk." }, { status: 401 });
    }
    if (
      profile.role !== "admin" &&
      profile.role !== "wali_kelas" &&
      profile.role !== "guru"
    ) {
      return NextResponse.json(
        { message: "Anda tidak memiliki akses ke status scanner." },
        { status: 403 },
      );
    }

    const supabase = await createClient();
    const [{ data: students, error: studentsError }, { data: classes, error: classesError }] =
      await Promise.all([
        supabase
          .from("students")
          .select("id, full_name, class_id, qr_version")
          .eq("active", true),
        supabase.from("classes").select("id, name"),
      ]);
    if (studentsError) throw studentsError;
    if (classesError) throw classesError;

    let visibleStudents = students;
    let visibleClassIds: Set<string> | null = null;
    if (profile.role !== "admin") {
      const { data: assignedClasses, error: assignedClassesError } =
        await supabase
          .from("classes")
          .select("id")
          .eq("homeroom_teacher_id", user.id);
      if (assignedClassesError) throw assignedClassesError;
      visibleClassIds = new Set((assignedClasses ?? []).map((item) => item.id));
      visibleStudents = students.filter((student) =>
        visibleClassIds?.has(student.class_id),
      );
    }

    const classNames = new Map(
      classes
        .filter(
          (item) => !visibleClassIds || visibleClassIds.has(item.id),
        )
        .map((item) => [item.id, item.name]),
    );
    const activeStudents = visibleStudents.map((student) => ({
      id: student.id,
      name: student.full_name,
      class: classNames.get(student.class_id) ?? "-",
      qr_version: student.qr_version,
    }));
    let reviewItems: ScanReviewItem[] = [];
    if (profile.role === "admin") {
      reviewItems = await createOfflineScanRepository().listReviewItems();
    }

    return NextResponse.json(
      {
        server_time: new Date().toISOString(),
        active_students: activeStudents,
        review_items: reviewItems,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Offline scan status error:", error);
    return NextResponse.json(
      { message: "Tidak dapat membaca status sinkronisasi." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { message: "Antrean scan terlalu besar." },
        { status: 413 },
      );
    }

    let body: unknown = null;
    try {
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
        return NextResponse.json(
          { message: "Antrean scan terlalu besar." },
          { status: 413 },
        );
      }
      body = JSON.parse(rawBody);
    } catch {
      body = null;
    }

    const parsed = batchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: parsed.error.issues.map((issue) => issue.message).join(", "),
        },
        { status: 400 },
      );
    }

    const { user, profile, authUnavailable } =
      await getCurrentUserWithProfile();
    if (authUnavailable) {
      return NextResponse.json(
        { message: "Layanan login sedang terganggu. Coba lagi sebentar lagi." },
        { status: 503 },
      );
    }
    if (!user) {
      return NextResponse.json({ message: "Silakan masuk." }, { status: 401 });
    }
    if (
      !profile?.active ||
      (profile.role !== "admin" &&
        profile.role !== "wali_kelas" &&
        profile.role !== "guru")
    ) {
      return NextResponse.json(
        { message: "Anda tidak memiliki akses untuk sinkronisasi scan." },
        { status: 403 },
      );
    }

    const rateLimit = checkRateLimitByKey(
      `scan-batch:${getClientAddress(request.headers)}`,
      { limit: 10, windowMs: 60_000 },
    );
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { message: "Terlalu banyak permintaan sinkronisasi." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds ?? 5),
          },
        },
      );
    }

    const offlineRepository = createOfflineScanRepository();
    let repository = offlineRepository;
    if (profile.role !== "admin") {
      const supabase = await createClient();
      const { data: classes, error: classesError } = await supabase
        .from("classes")
        .select("id")
        .eq("homeroom_teacher_id", user.id);
      if (classesError) throw classesError;
      const scopedRepository = withClassScope(
        offlineRepository,
        new Set((classes ?? []).map((classItem) => classItem.id)),
      );
      repository = {
        ...offlineRepository,
        findStudent: scopedRepository.findStudent,
      };
    }
    const synchronizedAt = new Date();
    const sortedItems = parsed.data.scans
      .map((item, index) => ({ item, index }))
      .sort(
        (left, right) =>
          Date.parse(left.item.client_timestamp) -
          Date.parse(right.item.client_timestamp),
      );
    const results: Array<BatchResult | undefined> = new Array(
      parsed.data.scans.length,
    );

    for (const { item, index } of sortedItems) {
      try {
        const existing = await repository.findOfflineScanByIdempotencyKey(
          item.idempotency_key,
        );
        if (existing) {
          results[index] = responseFromExisting(item, existing);
          continue;
        }

        const clientTime = new Date(item.client_timestamp);
        if (isSuspiciousOfflineTimestamp(clientTime, synchronizedAt)) {
          await repository.writeOfflineScanLog({
            student_id: null,
            raw_payload_hash: hashPayload(item.payload),
            result: "outside_hours",
            scanned_at: getJakartaTimestamp(synchronizedAt),
            device_label: item.device_label,
            is_offline: true,
            client_timestamp: clientTime.toISOString(),
            idempotency_key: item.idempotency_key,
            is_suspicious: true,
          });
          results[index] = {
            idempotency_key: item.idempotency_key,
            success: false,
            result: "suspicious",
            message:
              "Waktu scan lebih dari 24 jam atau berada di masa depan; perlu ditinjau admin.",
          };
          continue;
        }

        const result = await processScan(
          {
            payload: item.payload,
            deviceLabel: item.device_label,
            isOffline: true,
            clientTimestamp: clientTime.toISOString(),
            idempotencyKey: item.idempotency_key,
          },
          {
            repository,
            verifyPayload,
            now: synchronizedAt,
          },
        );

        results[index] = {
          idempotency_key: item.idempotency_key,
          ...result,
        };
      } catch (error) {
        console.error(
          `Offline scan processing failed (${item.idempotency_key}):`,
          error,
        );

        const existingAfterError =
          await repository.findOfflineScanByIdempotencyKey(
            item.idempotency_key,
          );
        if (existingAfterError) {
          results[index] = responseFromExisting(item, existingAfterError);
        } else {
          results[index] = {
            idempotency_key: item.idempotency_key,
            success: false,
            result: "error",
            message: "Scan belum tersinkron; scan akan dicoba kembali.",
          };
        }
      }
    }

    return NextResponse.json(
      { synchronized_at: synchronizedAt.toISOString(), results },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Offline scan batch API error:", error);
    return NextResponse.json(
      { message: "Terjadi kesalahan server saat sinkronisasi." },
      { status: 500 },
    );
  }
}
