"use client";

import { useState, type FormEvent } from "react";
import { updateStudentGuardianContactAction } from "@/app/actions/student-portal";

export function StudentGuardianContactForm({
  parentName,
  parentPhone,
}: {
  parentName: string;
  parentPhone: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const result = await updateStudentGuardianContactAction(
      new FormData(event.currentTarget),
    );
    setBusy(false);
    if (!result.success) {
      setError(result.error ?? "Kontak wali gagal diperbarui.");
      return;
    }

    setMessage(result.message ?? "Kontak wali berhasil diperbarui.");
  }

  return (
    <form
      onSubmit={(event) => void saveContact(event)}
      className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"
    >
      <label className="block space-y-1.5 text-sm font-medium">
        Nama orang tua/wali
        <input
          name="parent_name"
          type="text"
          maxLength={100}
          autoComplete="name"
          defaultValue={parentName}
          className="h-11 w-full rounded-lg border border-input bg-background px-3"
        />
        <span className="block text-xs font-normal text-muted-foreground">
          Boleh dikosongkan jika belum tersedia.
        </span>
      </label>

      <label className="block space-y-1.5 text-sm font-medium">
        Nomor WhatsApp orang tua/wali
        <input
          name="parent_phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          maxLength={40}
          defaultValue={parentPhone}
          placeholder="Contoh: 081234567890"
          className="h-11 w-full rounded-lg border border-input bg-background px-3"
        />
        <span className="block text-xs font-normal text-muted-foreground">
          Nomor disimpan dengan kode negara Indonesia (62).
        </span>
      </label>

      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm font-medium text-emerald-700">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Menyimpan..." : "Simpan kontak"}
      </button>
    </form>
  );
}
