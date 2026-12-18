import { z } from "zod";
import {
  AttendanceCorrectionReview,
  type AttendanceCorrectionRow,
} from "@/components/attendance-correction-admin";
import { MarkCorrectionRequestsRead } from "@/components/mark-correction-requests-read";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Permintaan Koreksi Absensi | Absensi Sekolah QR",
};

const statusSchema = z.enum(["all", "pending", "approved", "rejected"]);

export default async function AttendanceCorrectionRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { profile } = await requireRole(["admin", "guru", "wali_kelas"]);
  const params = await searchParams;
  const parsedStatus = statusSchema.safeParse(params.status);
  const status = parsedStatus.success ? parsedStatus.data : "pending";

  const supabase = await createClient();
  let requestQuery = supabase
    .from("attendance_correction_requests")
    .select(
      "id, attendance_id, attendance_date, original_status, requested_status, reason, status, admin_response, created_at, reviewed_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (status !== "all") {
    requestQuery = requestQuery.eq("status", status);
  }

  const { data: requests, error: requestsError } = await requestQuery;
  if (requestsError) {
    throw new Error(`Gagal membaca permintaan koreksi: ${requestsError.message}`);
  }

  const attendanceIds = [
    ...new Set((requests ?? []).map((request) => request.attendance_id)),
  ];
  const attendanceResult =
    attendanceIds.length > 0
      ? await supabase
          .from("attendance")
          .select("id, student_id, status")
          .in("id", attendanceIds)
      : { data: [], error: null };
  if (attendanceResult.error) {
    throw new Error(
      `Gagal membaca catatan absensi: ${attendanceResult.error.message}`,
    );
  }

  const studentIds = [
    ...new Set((attendanceResult.data ?? []).map((record) => record.student_id)),
  ];
  const studentResult =
    studentIds.length > 0
      ? await supabase
          .from("students")
          .select("id, full_name, nis")
          .in("id", studentIds)
      : { data: [], error: null };
  if (studentResult.error) {
    throw new Error(`Gagal membaca data siswa: ${studentResult.error.message}`);
  }

  const attendanceById = new Map(
    (attendanceResult.data ?? []).map((record) => [record.id, record]),
  );
  const studentsById = new Map(
    (studentResult.data ?? []).map((student) => [student.id, student]),
  );
  const rows: AttendanceCorrectionRow[] = (requests ?? []).map((request) => {
    const attendance = attendanceById.get(request.attendance_id);
    const student = attendance
      ? studentsById.get(attendance.student_id)
      : undefined;
    return {
      ...request,
      student_name: student?.full_name ?? "Siswa tidak ditemukan",
      nis: student?.nis ?? "-",
      current_status: attendance?.status ?? null,
    };
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          {profile.role === "admin"
            ? "TINJAUAN ADMIN"
            : "TINJAUAN GURU / WALI KELAS"}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Permintaan Koreksi Absensi
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Persetujuan akan memperbarui status absensi dan menyimpan alasan pada
          catatan absensi serta tercatat di jejak audit. Guru dan wali kelas hanya
          dapat meninjau permintaan dari kelas yang ditugaskan.
        </p>
      </header>

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="correction-status"
          className="text-sm font-medium text-muted-foreground"
        >
          Status
        </label>
        <select
          id="correction-status"
          name="status"
          defaultValue={status}
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="pending">Menunggu</option>
          <option value="approved">Disetujui</option>
          <option value="rejected">Ditolak</option>
          <option value="all">Semua</option>
        </select>
        <button
          type="submit"
          className="h-10 rounded-lg bg-foreground px-4 text-sm font-semibold text-background"
        >
          Tampilkan
        </button>
      </form>

      {profile.role !== "admin" && (
        <MarkCorrectionRequestsRead
          requestIds={(requests ?? [])
            .filter((request) => request.status === "pending")
            .map((request) => request.id)}
        />
      )}
      <AttendanceCorrectionReview rows={rows} />
    </div>
  );
}
