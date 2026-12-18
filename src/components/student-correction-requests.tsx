"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createAttendanceCorrectionRequestAction } from "@/app/actions/attendance-corrections";
import type {
  AttendanceCorrectionStatus,
  AttendanceStatus,
} from "@/types/database";

interface AttendanceOption {
  id: string;
  date: string;
  status: AttendanceStatus;
}

interface StudentCorrectionRequest {
  id: string;
  attendance_id: string;
  attendance_date: string;
  original_status: AttendanceStatus;
  requested_status: AttendanceStatus;
  reason: string;
  status: AttendanceCorrectionStatus;
  admin_response: string | null;
}

const attendanceStatusLabels: Record<AttendanceStatus, string> = {
  hadir: "Hadir",
  terlambat: "Terlambat",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
};

const requestStatusLabels: Record<AttendanceCorrectionStatus, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
};

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
  });
}

export function StudentCorrectionRequests({
  attendance,
  requests,
}: {
  attendance: AttendanceOption[];
  requests: StudentCorrectionRequest[];
}) {
  const router = useRouter();
  const [attendanceId, setAttendanceId] = useState("");
  const [requestedStatus, setRequestedStatus] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pendingAttendanceIds = new Set(
    requests
      .filter((request) => request.status === "pending")
      .map((request) => request.attendance_id),
  );
  const selectedAttendance = attendance.find((item) => item.id === attendanceId);

  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsSubmitting(true);

    const result = await createAttendanceCorrectionRequestAction(
      new FormData(event.currentTarget),
    );
    setIsSubmitting(false);
    if (!result.success) {
      setError(result.error ?? "Gagal mengirim permintaan.");
      return;
    }

    setMessage(result.message ?? "Permintaan berhasil dikirim.");
    setAttendanceId("");
    setRequestedStatus("");
    setReason("");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-semibold text-foreground">Ajukan koreksi absensi</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Pilih catatan dan status yang seharusnya. Administrator akan meninjau
          alasan Anda sebelum status absensi diperbarui.
        </p>

        {attendance.length === 0 ? (
          <p className="mt-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Belum ada catatan absensi yang dapat diajukan koreksi.
          </p>
        ) : (
          <form onSubmit={submitRequest} className="mt-4 space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </p>
            )}
            {message && (
              <p
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
              >
                {message}
              </p>
            )}

            <label className="block space-y-1.5 text-sm font-medium">
              Catatan absensi
              <select
                name="attendance_id"
                required
                value={attendanceId}
                onChange={(event) => {
                  setAttendanceId(event.target.value);
                  setRequestedStatus("");
                }}
                className="w-full rounded-lg border border-input bg-background px-3 py-2"
              >
                <option value="">Pilih tanggal</option>
                {attendance.map((record) => (
                  <option
                    key={record.id}
                    value={record.id}
                    disabled={pendingAttendanceIds.has(record.id)}
                  >
                    {formatDate(record.date)} —{" "}
                    {attendanceStatusLabels[record.status]}
                    {pendingAttendanceIds.has(record.id)
                      ? " (menunggu tinjauan)"
                      : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-sm font-medium">
              Status yang diminta
              <select
                name="requested_status"
                required
                value={requestedStatus}
                onChange={(event) => setRequestedStatus(event.target.value)}
                disabled={!selectedAttendance}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 disabled:opacity-60"
              >
                <option value="">Pilih status</option>
                {(Object.keys(attendanceStatusLabels) as AttendanceStatus[]).map(
                  (status) => (
                    <option
                      key={status}
                      value={status}
                      disabled={status === selectedAttendance?.status}
                    >
                      {attendanceStatusLabels[status]}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="block space-y-1.5 text-sm font-medium">
              Alasan
              <textarea
                name="reason"
                required
                minLength={10}
                maxLength={1000}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Jelaskan mengapa status absensi perlu dikoreksi."
                className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2"
              />
            </label>

            <button
              type="submit"
              disabled={
                isSubmitting ||
                !attendanceId ||
                !requestedStatus ||
                !reason.trim()
              }
              className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-background disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "Mengirim..." : "Kirim permintaan"}
            </button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="font-semibold text-foreground">Permintaan saya</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Menampilkan hingga 20 permintaan terbaru.
            </p>
          </div>
          <Link
            href="/permintaan-saya"
            className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted"
          >
            Lihat riwayat lengkap
          </Link>
        </div>
        {requests.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">
            Belum ada permintaan koreksi.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {requests.map((request) => (
              <li key={request.id} className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {formatDate(request.attendance_date)}
                    : {attendanceStatusLabels[request.original_status]} →{" "}
                    {attendanceStatusLabels[request.requested_status]}
                  </p>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                    {requestStatusLabels[request.status]}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {request.reason}
                </p>
                {request.admin_response && (
                  <p className="rounded-lg bg-muted/60 p-3 text-sm text-foreground">
                    <span className="font-semibold">Catatan admin: </span>
                    {request.admin_response}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
