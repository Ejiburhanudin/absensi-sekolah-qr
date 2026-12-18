"use client";

import { useState } from "react";
import {
  createParentPortalLinkAction,
  queueParentPortalLinkAction,
  revokeParentPortalLinkAction,
} from "@/app/actions/parent-portal";

interface ParentAccessControlsProps {
  studentId: string;
  studentName: string;
  canQueueWa?: boolean;
}

export function ParentAccessControls({
  studentId,
  studentName,
  canQueueWa = false,
}: ParentAccessControlsProps) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const createLink = async () => {
    setBusy(true);
    setLink(null);
    setExpiresAt(null);
    setNotice(null);
    try {
      const result = await createParentPortalLinkAction(studentId);
      setNotice({ success: result.success, message: result.message });
      if (result.success && result.url) {
        setLink(result.url);
        setExpiresAt(result.expiresAt ?? null);
      }
    } catch {
      setNotice({
        success: false,
        message: "Tautan orang tua tidak dapat dibuat.",
      });
    } finally {
      setBusy(false);
    }
  };

  const revokeLink = async () => {
    if (!window.confirm(`Cabut semua tautan orang tua untuk ${studentName}?`)) {
      return;
    }
    setBusy(true);
    setLink(null);
    setExpiresAt(null);
    setNotice(null);
    try {
      const result = await revokeParentPortalLinkAction(studentId);
      setNotice({ success: result.success, message: result.message });
    } catch {
      setNotice({
        success: false,
        message: "Tautan orang tua tidak dapat dicabut.",
      });
    } finally {
      setBusy(false);
    }
  };

  const queueLink = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await queueParentPortalLinkAction(studentId);
      setNotice({ success: result.success, message: result.message });
    } catch {
      setNotice({
        success: false,
        message: "Tautan tidak dapat dimasukkan ke antrean.",
      });
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setNotice({ success: true, message: "Tautan berhasil disalin." });
    } catch {
      setNotice({
        success: false,
        message: "Tautan tidak dapat disalin. Silakan salin secara manual.",
      });
    }
  };

  return (
    <details className="min-w-52 text-left">
      <summary className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
        Portal orang tua
      </summary>
      <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <button
          className="w-full rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          disabled={busy}
          onClick={createLink}
          type="button"
        >
          Buat tautan orang tua
        </button>
        <button
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          disabled={busy}
          onClick={revokeLink}
          type="button"
        >
          Cabut tautan
        </button>
        <button
          className="w-full rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
          disabled={busy || !canQueueWa}
          onClick={queueLink}
          type="button"
        >
          Kirim tautan via WA
        </button>
        {!canQueueWa && (
          <p className="text-xs text-slate-500">
            Nomor WhatsApp belum ada atau belum memberi izin.
          </p>
        )}
        {link && (
          <div className="space-y-2 rounded-lg bg-blue-50 p-3">
            <p className="text-xs font-semibold text-blue-900">
              Simpan tautan sekarang. Tautan tidak dapat ditampilkan lagi setelah halaman ditutup.
            </p>
            <input
              aria-label={`Tautan portal ${studentName}`}
              className="w-full rounded-md border border-blue-200 bg-white px-2 py-2 text-xs text-slate-800"
              readOnly
              value={link}
            />
            {expiresAt && (
              <p className="text-[11px] text-blue-800">
                Berlaku sampai{" "}
                {new Date(expiresAt).toLocaleDateString("id-ID", {
                  timeZone: "Asia/Jakarta",
                  dateStyle: "long",
                })}
              </p>
            )}
            <button
              className="rounded-md border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800"
              onClick={copyLink}
              type="button"
            >
              Salin tautan
            </button>
          </div>
        )}
        {notice && (
          <p
            className={`rounded-lg px-3 py-2 text-xs ${
              notice.success
                ? "bg-emerald-50 text-emerald-800"
                : "bg-rose-50 text-rose-800"
            }`}
            role={notice.success ? "status" : "alert"}
          >
            {notice.message}
          </p>
        )}
      </div>
    </details>
  );
}
