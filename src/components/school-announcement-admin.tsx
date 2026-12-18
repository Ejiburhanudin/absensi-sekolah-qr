"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  deleteSchoolAnnouncementAction,
  saveSchoolAnnouncementAction,
} from "@/app/actions/student-portal";
import type {
  Class,
  SchoolAnnouncement,
  SchoolAnnouncementKind,
} from "@/types/database";

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
  });
}

export function SchoolAnnouncementAdmin({
  announcements,
  classes,
  canManageAll,
  currentUserId,
}: {
  announcements: SchoolAnnouncement[];
  classes: Class[];
  canManageAll: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<SchoolAnnouncement | null>(null);
  const [kind, setKind] = useState<SchoolAnnouncementKind>("announcement");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function saveAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const result = await saveSchoolAnnouncementAction(
      new FormData(event.currentTarget),
    );
    setBusy(false);
    if (!result.success) {
      setError(result.error ?? "Pengumuman gagal disimpan.");
      return;
    }

    setEditing(null);
    setKind("announcement");
    setMessage(result.message ?? "Pengumuman berhasil disimpan.");
    router.refresh();
  }

  async function removeAnnouncement(announcement: SchoolAnnouncement) {
    if (!confirm(`Hapus "${announcement.title}"?`)) return;

    setBusy(true);
    setError("");
    setMessage("");
    const result = await deleteSchoolAnnouncementAction(announcement.id);
    setBusy(false);
    if (!result.success) {
      setError(result.error ?? "Pengumuman gagal dihapus.");
      return;
    }

    if (editing?.id === announcement.id) {
      setEditing(null);
      setKind("announcement");
    }
    setMessage(result.message ?? "Pengumuman berhasil dihapus.");
    router.refresh();
  }

  const classNameById = new Map(classes.map((item) => [item.id, item.name]));

  return (
    <div className="space-y-6">
      <form
        key={editing?.id ?? "new"}
        onSubmit={(event) => void saveAnnouncement(event)}
        className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {editing ? "Ubah konten" : "Buat pengumuman atau tugas"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManageAll
              ? "Targetkan seluruh sekolah atau satu kelas. Draf hanya terlihat oleh admin."
              : "Konten hanya dapat ditujukan untuk kelas yang Anda ajar. Draf Anda hanya terlihat oleh Anda dan admin."}
          </p>
          {!canManageAll && classes.length === 0 && (
            <p className="mt-2 text-sm font-medium text-amber-800">
              Akun Anda belum ditugaskan ke kelas. Hubungi administrator agar
              dapat membuat pengumuman atau tugas.
            </p>
          )}
        </div>

        <input type="hidden" name="id" value={editing?.id ?? ""} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            Jenis konten
            <select
              name="kind"
              value={kind}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value === "announcement" || value === "task") {
                  setKind(value);
                }
              }}
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              <option value="announcement">Pengumuman</option>
              <option value="task">Tugas</option>
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Target kelas
            <select
              name="target_class_id"
              required={!canManageAll}
              defaultValue={
                editing?.target_class_id ?? (canManageAll ? "" : classes[0]?.id ?? "")
              }
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              {canManageAll && <option value="">Seluruh sekolah</option>}
              {!canManageAll && classes.length === 0 && (
                <option value="">Belum ada kelas yang ditugaskan</option>
              )}
              {classes.map((classItem) => (
                <option key={classItem.id} value={classItem.id}>
                  {classItem.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1.5 text-sm font-medium">
          Judul
          <input
            name="title"
            required
            maxLength={160}
            defaultValue={editing?.title ?? ""}
            className="h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          Isi
          <textarea
            name="body"
            required
            rows={5}
            maxLength={5000}
            defaultValue={editing?.body ?? ""}
            className="w-full rounded-lg border border-input bg-background px-3 py-2"
          />
        </label>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          {kind === "task" ? (
            <label className="space-y-1.5 text-sm font-medium">
              Tenggat tugas (opsional)
              <input
                name="due_date"
                type="date"
                defaultValue={editing?.due_date ?? ""}
                className="block h-10 rounded-lg border border-input bg-background px-3"
              />
            </label>
          ) : (
            <span className="text-sm text-muted-foreground">
              Tenggat waktu hanya digunakan untuk tugas.
            </span>
          )}
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              name="published"
              type="checkbox"
              defaultChecked={editing?.published ?? false}
              className="h-4 w-4 rounded border-input"
            />
            Publikasikan kepada siswa
          </label>
        </div>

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
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy || (!canManageAll && classes.length === 0)}
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan"}
          </button>
          {editing && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(null);
                setKind("announcement");
              }}
              className="rounded-lg border border-input px-4 py-2.5 text-sm font-semibold text-foreground disabled:opacity-50"
            >
              Batal mengubah
            </button>
          )}
        </div>
      </form>

      <section aria-label="Konten yang sudah dibuat" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold text-foreground">
            Konten terbaru
          </h2>
          <p className="text-sm text-muted-foreground">
            Menampilkan maksimal 100 konten
          </p>
        </div>
        {announcements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Belum ada pengumuman atau tugas.
          </div>
        ) : (
          announcements.map((announcement) => (
            <article
              key={announcement.id}
              className="rounded-2xl border border-border bg-card p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                    {announcement.kind === "task" ? "Tugas" : "Pengumuman"} ·{" "}
                    {announcement.target_class_id
                      ? `Kelas ${classNameById.get(announcement.target_class_id) ?? "tidak ditemukan"}`
                      : "Seluruh sekolah"}
                  </p>
                  <h3 className="mt-1 font-semibold text-foreground">
                    {announcement.title}
                  </h3>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    announcement.published
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {announcement.published ? "Dipublikasikan" : "Draf"}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {announcement.body}
              </p>
              {announcement.due_date && (
                <p className="mt-3 text-sm font-medium text-foreground">
                  Tenggat: {formatDate(announcement.due_date)}
                </p>
              )}
              {(canManageAll || announcement.created_by === currentUserId) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setMessage("");
                      setKind(announcement.kind);
                      setEditing(announcement);
                    }}
                    className="rounded-lg border border-input px-3.5 py-2 text-sm font-semibold text-foreground disabled:opacity-50"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removeAnnouncement(announcement)}
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-800 disabled:opacity-50"
                  >
                    Hapus
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
