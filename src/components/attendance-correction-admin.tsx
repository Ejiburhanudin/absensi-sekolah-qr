"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reviewAttendanceCorrectionRequestAction } from "@/app/actions/attendance-corrections";
import type {
  AttendanceCorrectionStatus,
  AttendanceStatus,
} from "@/types/database";

export interface AttendanceCorrectionRow {
  id: string;
  student_name: string;
  nis: string;
  attendance_date: string;
  current_status: AttendanceStatus | null;
  original_status: AttendanceStatus;
  requested_status: AttendanceStatus;
  reason: string;
  status: AttendanceCorrectionStatus;
  admin_response: string | null;
  created_at: string;
  reviewed_at: string | null;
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

function formatTimestamp(timestamp: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

export function AttendanceCorrectionReview({
  rows,
}: {
  rows: AttendanceCorrectionRow[];
}) {
  const router = useRouter();
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  async function reviewRequest(
    row: AttendanceCorrectionRow,
    decision: "approved" | "rejected",
  ) {
    const decisionText = decision === "approved" ? "menyetujui" : "menolak";
    if (!confirm(`Yakin ingin ${decisionText} permintaan dari ${row.student_name}?`)) {
      return;
    }

    setProcessingId(row.id);
    setErrors((current) => ({ ...current, [row.id]: "" }));
    const result = await reviewAttendanceCorrectionRequestAction(
      row.id,
      decision,
      responses[row.id] ?? "",
    );
    setProcessingId(null);
    if (!result.success) {
      setErrors((current) => ({
        ...current,
        [row.id]: result.error ?? "Gagal meninjau permintaan.",
      }));
      return;
    }
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        Tidak ada permintaan pada filter ini.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {rows.map((row) => (
        <article
          key={row.id}
          className="rounded-2xl border border-border bg-card p-5 shadow-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-semibold text-foreground">{row.student_name}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                NIS {row.nis} · {formatDate(row.attendance_date)}
              </p>
            </div>
            <span className="w-fit rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
              {requestStatusLabels[row.status]}
            </span>
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                Status awal
              </dt>
              <dd className="mt-1 font-semibold text-foreground">
                {attendanceStatusLabels[row.original_status]}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                Status yang diminta
              </dt>
              <dd className="mt-1 font-semibold text-foreground">
                {attendanceStatusLabels[row.requested_status]}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                Status saat ini
              </dt>
              <dd className="mt-1 font-semibold text-foreground">
                {row.current_status
                  ? attendanceStatusLabels[row.current_status]
                  : "Catatan absensi tidak ditemukan"}
              </dd>
            </div>
          </dl>

          <div className="mt-4 rounded-xl bg-muted/50 p-4">
            <p className="text-xs font-semibold text-muted-foreground">Alasan siswa</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground">
              {row.reason}
            </p>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Diajukan {formatTimestamp(row.created_at)}
          </p>

          {row.status === "pending" ? (
            <div className="mt-4 space-y-3">
              <label className="block space-y-1.5 text-sm font-medium">
                Catatan untuk siswa (opsional)
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={responses[row.id] ?? ""}
                  onChange={(event) =>
                    setResponses((current) => ({
                      ...current,
                      [row.id]: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-input bg-background px-3 py-2"
                />
              </label>
              {errors[row.id] && (
                <p role="alert" className="text-sm text-red-700">
                  {errors[row.id]}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={processingId !== null}
                  onClick={() => void reviewRequest(row, "approved")}
                  className="rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {processingId === row.id ? "Menyimpan..." : "Setujui & perbarui"}
                </button>
                <button
                  type="button"
                  disabled={processingId !== null}
                  onClick={() => void reviewRequest(row, "rejected")}
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                >
                  Tolak
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-border p-3 text-sm">
              <p className="text-xs text-muted-foreground">
                Ditinjau{" "}
                {row.reviewed_at ? formatTimestamp(row.reviewed_at) : ""}
              </p>
              <p className="mt-1 text-foreground">
                {row.admin_response || "Tidak ada catatan dari peninjau."}
              </p>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
