"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimitByKey } from "@/lib/security/rate-limit";
import {
  createCorrectionRequestSchema,
  isCorrectionStatusChange,
  markCorrectionRequestsReadSchema,
  reviewCorrectionRequestSchema,
} from "@/types/attendance-corrections";

export type CorrectionActionResult = {
  success: boolean;
  message?: string;
  error?: string;
};

export async function getCorrectionRequestNotificationCountAction(): Promise<number> {
  const { user, profile } = await requireRole(["admin", "guru", "wali_kelas"]);
  const supabase = await createClient();

  if (profile.role === "admin") {
    const { count, error } = await supabase
      .from("attendance_correction_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    if (error) {
      throw new Error(
        `Gagal menghitung permintaan koreksi yang menunggu: ${error.message}`,
      );
    }
    return count ?? 0;
  }

  const { data: pendingRequests, error: requestsError } = await supabase
    .from("attendance_correction_requests")
    .select("id")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  if (requestsError) {
    throw new Error(
      `Gagal menghitung permintaan koreksi yang belum dibaca: ${requestsError.message}`,
    );
  }

  const requestIds = (pendingRequests ?? []).map((request) => request.id);
  if (requestIds.length === 0) return 0;

  const { data: reads, error: readsError } = await supabase
    .from("attendance_correction_request_reads")
    .select("request_id")
    .eq("user_id", user.id)
    .in("request_id", requestIds);
  if (readsError) {
    throw new Error(
      `Gagal membaca status baca permintaan koreksi: ${readsError.message}`,
    );
  }

  const readIds = new Set((reads ?? []).map((read) => read.request_id));
  return requestIds.filter((requestId) => !readIds.has(requestId)).length;
}

export async function markAttendanceCorrectionRequestsReadAction(
  requestIds: string[],
): Promise<CorrectionActionResult> {
  const { user } = await requireRole(["guru", "wali_kelas"]);
  const parsed = markCorrectionRequestsReadSchema.safeParse({
    request_ids: requestIds,
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Daftar permintaan tidak valid.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("attendance_correction_request_reads")
    .upsert(
      parsed.data.request_ids.map((requestId) => ({
        user_id: user.id,
        request_id: requestId,
      })),
      { onConflict: "user_id,request_id", ignoreDuplicates: true },
    );
  if (error) {
    throw new Error(`Gagal menyimpan status baca permintaan: ${error.message}`);
  }

  revalidatePath("/permintaan-absensi");
  return { success: true };
}

export async function createAttendanceCorrectionRequestAction(
  formData: FormData,
): Promise<CorrectionActionResult> {
  const { user } = await requireRole(["siswa"]);
  const rateLimit = checkRateLimitByKey(`correction-request:${user.id}`, {
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: `Batas pengajuan tercapai. Coba lagi dalam ${rateLimit.retryAfterSeconds} detik.`,
    };
  }

  const parsed = createCorrectionRequestSchema.safeParse({
    attendance_id: formData.get("attendance_id"),
    requested_status: formData.get("requested_status"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data permintaan tidak valid.",
    };
  }

  const supabase = await createClient();
  const { data: studentProfiles, error: profileError } = await supabase.rpc(
    "get_student_portal_profile",
  );
  if (profileError) {
    throw new Error(`Gagal memeriksa akun siswa: ${profileError.message}`);
  }
  const student = studentProfiles?.[0];
  if (!student) {
    return {
      success: false,
      error: "Akun siswa tidak terhubung ke data siswa yang aktif.",
    };
  }

  const { data: attendance, error: attendanceError } = await supabase
    .from("attendance")
    .select("id, date, status")
    .eq("id", parsed.data.attendance_id)
    .eq("student_id", student.student_id)
    .maybeSingle();
  if (attendanceError) {
    throw new Error(`Gagal memeriksa catatan absensi: ${attendanceError.message}`);
  }
  if (!attendance) {
    return {
      success: false,
      error: "Catatan absensi tidak ditemukan pada akun Anda.",
    };
  }
  if (!isCorrectionStatusChange(attendance.status, parsed.data.requested_status)) {
    return {
      success: false,
      error: "Status yang diminta sama dengan status absensi saat ini.",
    };
  }

  const { error: insertError } = await supabase
    .from("attendance_correction_requests")
    .insert({
      attendance_id: attendance.id,
      attendance_date: attendance.date,
      original_status: attendance.status,
      requested_status: parsed.data.requested_status,
      reason: parsed.data.reason,
    });

  if (insertError?.code === "23505") {
    return {
      success: false,
      error: "Masih ada permintaan yang menunggu untuk catatan ini.",
    };
  }
  if (insertError) {
    throw new Error(`Gagal mengirim permintaan koreksi: ${insertError.message}`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/permintaan-saya");
  return {
    success: true,
    message: "Permintaan terkirim dan menunggu peninjauan.",
  };
}

export async function reviewAttendanceCorrectionRequestAction(
  requestId: string,
  decision: string,
  adminResponse: string,
): Promise<CorrectionActionResult> {
  await requireRole(["admin", "guru", "wali_kelas"]);
  const parsed = reviewCorrectionRequestSchema.safeParse({
    request_id: requestId,
    decision,
    admin_response: adminResponse,
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Keputusan tidak valid.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc(
    "review_attendance_correction_request",
    {
      p_request_id: parsed.data.request_id,
      p_decision: parsed.data.decision,
      p_admin_response: parsed.data.admin_response || null,
    },
  );
  if (error) {
    if (error.code === "P0002") {
      return {
        success: false,
        error:
          "Permintaan sudah ditinjau atau status absensi berubah. Periksa kembali sebelum memutuskan.",
      };
    }
    if (error.code === "42501") {
      return {
        success: false,
        error: "Anda tidak memiliki izin untuk meninjau permintaan.",
      };
    }
    throw new Error(`Gagal menyimpan keputusan koreksi: ${error.message}`);
  }

  revalidatePath("/permintaan-absensi");
  revalidatePath("/permintaan-saya");
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
  return {
    success: true,
    message:
      parsed.data.decision === "approved"
        ? "Permintaan disetujui dan status absensi diperbarui."
        : "Permintaan ditolak.",
  };
}
