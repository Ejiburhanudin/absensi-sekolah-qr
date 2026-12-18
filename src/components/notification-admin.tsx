"use client";

import { useActionState } from "react";
import {
  retryNotification,
  sendTestMessage,
} from "@/app/(dashboard)/notifikasi/actions";
import type { NotificationStatus, NotificationType } from "@/types/database";

export interface NotificationAdminRow {
  id: string;
  student_name: string;
  parent_phone: string | null;
  type: NotificationType;
  message: string;
  status: NotificationStatus;
  attempts: number;
  last_error: string | null;
  created_at: string;
}

const statusLabels: Record<NotificationStatus, string> = {
  pending: "Menunggu",
  sent: "Terkirim",
  failed: "Gagal",
};

const statusStyles: Record<NotificationStatus, string> = {
  pending: "bg-amber-50 text-amber-800",
  sent: "bg-emerald-50 text-emerald-800",
  failed: "bg-rose-50 text-rose-800",
};

export function NotificationTestForm() {
  const [state, formAction, pending] = useActionState(sendTestMessage, null);

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      <label className="min-w-0 flex-1 space-y-1.5">
        <span className="text-foreground text-sm font-semibold">
          Nomor WhatsApp tujuan
        </span>
        <input
          autoComplete="tel"
          className="border-input bg-background focus:border-ring focus:ring-ring/40 h-11 w-full rounded-xl border px-3 text-sm transition outline-none focus:ring-2"
          name="phone"
          placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx"
          required
          type="tel"
        />
      </label>
      <button
        className="bg-foreground text-background inline-flex h-11 shrink-0 items-center justify-center rounded-xl px-5 text-sm font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        {pending ? "Mengirim..." : "Tes kirim"}
      </button>
      {state && (
        <p
          className={`text-sm sm:basis-full ${
            state.success ? "text-emerald-700" : "text-rose-700"
          }`}
          role="status"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

export function NotificationQueueTable({
  rows,
}: {
  rows: NotificationAdminRow[];
}) {
  if (rows.length === 0) {
    return (
      <div className="border-border bg-card rounded-2xl border border-dashed px-6 py-12 text-center">
        <p className="text-foreground font-semibold">
          Belum ada notifikasi pada filter ini.
        </p>
        <p className="text-muted-foreground mt-1 text-sm">
          Entri antrean akan muncul setelah absensi tercatat.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <article
          className="border-border bg-card rounded-2xl border p-4 shadow-sm sm:p-5"
          key={row.id}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-foreground font-semibold">
                  {row.student_name}
                </h3>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[row.status]}`}
                >
                  {statusLabels[row.status]}
                </span>
                <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-xs font-medium">
                  {row.type === "check_in"
                    ? "Masuk"
                    : row.type === "check_out"
                      ? "Pulang"
                      : row.type === "absent"
                        ? "Alpa"
                        : "Portal orang tua"}
                </span>
              </div>
              <p className="text-muted-foreground mt-1 text-xs">
                {row.parent_phone || "Nomor orang tua belum diisi"} ·{" "}
                {new Date(row.created_at).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                WIB · {row.attempts} percobaan
              </p>
              <p className="text-foreground mt-3 text-sm leading-6 whitespace-pre-wrap">
                {row.message}
              </p>
              {row.last_error && (
                <p className="mt-2 text-sm text-rose-700">
                  Kesalahan terakhir: {row.last_error}
                </p>
              )}
            </div>
            {row.status === "failed" && (
              <form action={retryNotification}>
                <input name="id" type="hidden" value={row.id} />
                <button
                  className="border-border text-foreground hover:bg-muted inline-flex h-10 w-full items-center justify-center rounded-xl border px-4 text-sm font-semibold transition sm:w-auto"
                  type="submit"
                >
                  Kirim ulang
                </button>
              </form>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
