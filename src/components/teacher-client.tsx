"use client";

import { useState } from "react";
import {
  createTeacherAction,
  resetTeacherPasswordAction,
  toggleTeacherActiveAction,
} from "@/app/actions/master";
import type { Profile } from "@/types/database";

interface TeacherClientProps {
  initialTeachers: Profile[];
}

export function TeacherClient({ initialTeachers }: TeacherClientProps) {
  const [teachers, setTeachers] = useState(initialTeachers);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password sementara yang HANYA ditampilkan sekali di layar setelah berhasil dibuat
  const [createdPasswordNotice, setCreatedPasswordNotice] = useState<{
    email: string;
    fullName: string;
    tempPassword: string;
    action: "created" | "reset";
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email"));
    const fullName = String(formData.get("full_name"));

    const res = await createTeacherAction(formData);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Gagal membuat akun");
    } else {
      setModalOpen(false);
      if (res.data?.tempPassword) {
        setCreatedPasswordNotice({
          email,
          fullName,
          tempPassword: res.data.tempPassword,
          action: "created",
        });
      } else {
        window.location.reload();
      }
    }
  };

  const handleResetPassword = async (id: string, name: string) => {
    if (
      !confirm(
        `Reset sandi akun ${name}? Sandi lama langsung tidak berlaku dan sandi baru hanya ditampilkan sekali.`,
      )
    ) {
      return;
    }

    setLoading(true);
    setError(null);
    const result = await resetTeacherPasswordAction(id);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error || "Gagal mereset sandi akun guru.");
      return;
    }

    setCreatedPasswordNotice({
      ...result.data,
      action: "reset",
    });
  };

  const handleToggleStatus = async (id: string, currentStatus: boolean, name: string) => {
    const actionText = currentStatus ? "menonaktifkan" : "mengaktifkan";
    if (!confirm(`Apakah Anda yakin ingin ${actionText} akun "${name}"?`)) return;

    setLoading(true);
    const res = await toggleTeacherActiveAction(id);
    setLoading(false);

    if (!res.success) {
      alert(res.error);
    } else {
      setTeachers((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, active: res.data?.active ?? !currentStatus } : t,
        ),
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Manajemen Guru & Wali Kelas
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tambah akun guru baru melalui Supabase Auth & atur hak akses peran.
          </p>
        </div>
        <button
          onClick={() => {
            setError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90"
        >
          + Tambah Guru / Wali
        </button>
      </div>

      {/* Notifikasi Kata Sandi Sementara (SEKALI TAMPIL) */}
      {createdPasswordNotice && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-5 shadow-sm dark:border-amber-600 dark:bg-amber-950/40">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-base font-bold text-amber-900 dark:text-amber-200">
                KATA SANDI SEMENTARA (HANYA DITAMPILKAN SEKALI)
              </h3>
              <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
                {createdPasswordNotice.action === "created"
                  ? "Akun untuk "
                  : "Sandi akun "}
                <span className="font-semibold">{createdPasswordNotice.fullName}</span> (
                {createdPasswordNotice.email})
                {createdPasswordNotice.action === "created"
                  ? " berhasil dibuat."
                  : " berhasil direset; sandi lama sudah tidak berlaku."}{" "}
                Harap salin dan berikan sandi baru kepada guru sekarang.
              </p>
              <div className="mt-3 inline-flex items-center gap-3 rounded-lg border border-amber-300 bg-white p-3 font-mono text-base font-bold text-zinc-900 dark:border-amber-700 dark:bg-black dark:text-zinc-100">
                <span>{createdPasswordNotice.tempPassword}</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        createdPasswordNotice.tempPassword,
                      );
                      alert("Kata sandi berhasil disalin ke clipboard.");
                    } catch {
                      alert(
                        "Kata sandi tidak dapat disalin otomatis. Pilih dan salin sandi yang tampil secara manual.",
                      );
                    }
                  }}
                  className="rounded bg-amber-200 px-2 py-1 text-xs font-sans text-amber-900 hover:bg-amber-300 dark:bg-amber-800 dark:text-amber-100"
                >
                  Salin Sandi
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (createdPasswordNotice.action === "created") {
                  window.location.reload();
                } else {
                  setCreatedPasswordNotice(null);
                }
              }}
              className="text-xs font-semibold text-amber-700 hover:text-amber-900 dark:text-amber-400"
            >
              {createdPasswordNotice.action === "created"
                ? "Selesai & muat ulang"
                : "Tutup"}
            </button>
          </div>
        </div>
      )}

      {error && !modalOpen && (
        <p
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          role="alert"
        >
          {error}
        </p>
      )}

      {/* Tabel Data Guru */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-foreground">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-6 py-3.5">Nama Lengkap</th>
                <th className="px-6 py-3.5">Peran</th>
                <th className="px-6 py-3.5">No. Telepon / WA</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {teachers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">
                    Belum ada guru yang terdaftar.
                  </td>
                </tr>
              ) : (
                teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-muted/30">
                    <td className="px-6 py-4 font-semibold text-foreground">{t.full_name}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize text-foreground">
                        {t.role.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">{t.phone || "-"}</td>
                    <td className="px-6 py-4">
                      {t.active ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                          <span className="h-2 w-2 rounded-full bg-red-500" />
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {t.role !== "admin" && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              void handleResetPassword(t.id, t.full_name)
                            }
                            className="rounded-md px-2.5 py-1 text-xs font-medium text-blue-700 transition hover:bg-blue-50 disabled:opacity-50 dark:text-blue-300 dark:hover:bg-blue-950/30"
                          >
                            Reset sandi
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            void handleToggleStatus(t.id, t.active, t.full_name)
                          }
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition disabled:opacity-50 ${
                            t.active
                              ? "text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                              : "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                          }`}
                        >
                          {t.active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah Guru */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-lg">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Tambah Akun Guru / Wali Kelas
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Akun akan dibuat di sistem Supabase Auth dengan kata sandi acak.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Nama Lengkap & Gelar
                </label>
                <input
                  name="full_name"
                  required
                  placeholder="Contoh: Dra. Hj. Siti Aminah, M.Pd"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">
                  Alamat Email (untuk Login)
                </label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="guru@sekolah.sch.id"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">
                  Peran Pengguna
                </label>
                <select
                  name="role"
                  required
                  defaultValue="guru"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                >
                  <option value="guru">Guru Pengajar (Hanya Lihat Laporan)</option>
                  <option value="wali_kelas">Wali Kelas (Kelola Siswa, Manual & Scanner)</option>
                  <option value="admin">Administrator (Akses Penuh)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">
                  Nomor WhatsApp (Opsional)
                </label>
                <input
                  name="phone"
                  placeholder="08123456789 atau 628123456789"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-input bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? "Membuat Akun..." : "Buat Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
