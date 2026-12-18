"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  saveStudentAction,
  toggleStudentActiveAction,
  reissueStudentQrAction,
  deleteStudentAction,
} from "@/app/actions/master";
import {
  createStudentAccountAction,
  resetStudentAccountPasswordAction,
} from "@/app/actions/student-accounts";
import { StudentImportModal } from "@/components/student-import-modal";
import { BulkPromoteModal } from "@/components/bulk-promote-modal";
import { ParentAccessControls } from "@/components/parent-access-controls";
import type { Student, Class } from "@/types/database";

interface StudentClientProps {
  initialStudents: Array<Student & { classes?: Class | null }>;
  classes: Class[];
  classLoadError: string | null;
  totalCount: number;
  currentPage: number;
  pageSize: number;
  currentSearch: string;
  currentClassId: string;
}

export function StudentClient({
  initialStudents,
  classes,
  classLoadError,
  totalCount,
  currentPage,
  pageSize,
  currentSearch,
  currentClassId,
}: StudentClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [students, setStudents] = useState(initialStudents);
  const [search, setSearch] = useState(currentSearch);
  const [selectedClass, setSelectedClass] = useState(currentClassId);

  // Modals
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountCredentials, setAccountCredentials] = useState<{
    nis: string;
    fullName: string;
    temporaryPassword: string;
    mode: "created" | "reset";
  } | null>(null);

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  const updateFilters = (newSearch: string, newClassId: string, newPage: number = 1) => {
    const params = new URLSearchParams(searchParams.toString());
    if (newSearch) params.set("q", newSearch);
    else params.delete("q");

    if (newClassId) params.set("class", newClassId);
    else params.delete("class");

    params.set("page", String(newPage));
    router.push(`/siswa?${params.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilters(search, selectedClass, 1);
  };

  const handleClassFilterChange = (classId: string) => {
    setSelectedClass(classId);
    updateFilters(search, classId, 1);
  };

  const openAddModal = () => {
    setEditingStudent(null);
    setError(null);
    setEditModalOpen(true);
  };

  const openEditModal = (s: Student) => {
    setEditingStudent(s);
    setError(null);
    setEditModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    if (editingStudent) {
      formData.append("id", editingStudent.id);
    }

    const res = await saveStudentAction(formData);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Gagal menyimpan data siswa");
    } else {
      setEditModalOpen(false);
      window.location.reload();
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: boolean, name: string) => {
    const actionText = currentStatus ? "menonaktifkan (soft delete)" : "mengaktifkan";
    if (!confirm(`Apakah Anda yakin ingin ${actionText} siswa "${name}"?`)) return;

    setLoading(true);
    const res = await toggleStudentActiveAction(id);
    setLoading(false);

    if (!res.success) {
      alert(res.error);
    } else {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, active: res.data?.active ?? !currentStatus } : s,
        ),
      );
    }
  };

  const handleDeleteStudent = async (id: string, name: string) => {
    const confirmed = confirm(
      `Hapus permanen data siswa "${name}"?\n\nAkun login, catatan absensi, tautan orang tua, dan antrean notifikasi siswa ini juga akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
    );
    if (!confirmed) return;

    setLoading(true);
    const res = await deleteStudentAction(id);
    setLoading(false);

    if (!res.success) {
      alert(res.error || "Gagal menghapus data siswa.");
      return;
    }

    setStudents((prev) => prev.filter((student) => student.id !== id));
    if (students.length === 1 && currentPage > 1) {
      updateFilters(search, selectedClass, currentPage - 1);
    } else {
      router.refresh();
    }
  };

  const handleCreateStudentAccount = async (studentId: string, name: string) => {
    if (
      !confirm(
        `Buat akun login untuk ${name}? Siswa akan masuk menggunakan NIS dan kata sandi sementara.`,
      )
    ) {
      return;
    }

    setLoading(true);
    setAccountError(null);
    setAccountCredentials(null);
    const result = await createStudentAccountAction(studentId);
    setLoading(false);

    if (!result.success || !result.data) {
      setAccountError(result.error || "Gagal membuat akun siswa.");
      return;
    }
    const account = result.data;

    setStudents((current) =>
      current.map((student) =>
        student.id === studentId
          ? { ...student, auth_user_id: account.authUserId }
          : student,
      ),
    );
    setAccountCredentials({
      nis: account.nis,
      fullName: account.fullName,
      temporaryPassword: account.temporaryPassword,
      mode: "created",
    });
    router.refresh();
  };

  const handleResetStudentPassword = async (studentId: string, name: string) => {
    if (
      !confirm(
        `Reset kata sandi akun ${name}? Kata sandi lama tidak akan berlaku dan siswa harus mengganti kata sandi baru saat masuk berikutnya.`,
      )
    ) {
      return;
    }

    setLoading(true);
    setAccountError(null);
    setAccountCredentials(null);
    const result = await resetStudentAccountPasswordAction(studentId);
    setLoading(false);

    if (!result.success || !result.data) {
      setAccountError(result.error || "Gagal mereset kata sandi siswa.");
      return;
    }

    setAccountCredentials({
      ...result.data,
      mode: "reset",
    });
  };

  const handleReissueQr = async (id: string, name: string, currentVersion: number = 1) => {
    if (
      !confirm(
        `Konfirmasi Terbitkan Ulang QR untuk "${name}":\n\nVersi saat ini adalah v${currentVersion}. Versi baru (v${
          currentVersion + 1
        }) akan diterbitkan dan kartu lama otomatis DITOLAK saat dipindai. Lanjutkan?`,
      )
    ) {
      return;
    }

    setLoading(true);
    const res = await reissueStudentQrAction(id);
    setLoading(false);

    if (!res.success) {
      alert(res.error);
    } else {
      alert(res.message);
      setStudents((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, qr_version: (s.qr_version || 1) + 1 } : s,
        ),
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Manajemen Data Siswa
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola data murid, kontak WhatsApp orang tua, impor CSV, dan pemindahan kelas massal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/cetak-kartu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            🖨️ Cetak Kartu
          </Link>
          <button
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            📥 Impor CSV
          </button>
          <button
            onClick={() => setPromoteModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            👥 Naik Kelas Massal
          </button>
          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90"
          >
            + Tambah Siswa
          </button>
        </div>
      </div>

      {classLoadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          Gagal memuat daftar kelas: {classLoadError}
        </div>
      )}

      {accountError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {accountError}
        </div>
      )}
      {accountCredentials && (
        <section
          aria-live="polite"
          className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-bold">
                Kata sandi {accountCredentials.fullName}{" "}
                {accountCredentials.mode === "created"
                  ? "berhasil dibuat"
                  : "berhasil direset"}
              </h2>
              <p className="mt-1">
                Berikan NIS dan kata sandi sementara ini kepada siswa secara
                aman. Kata sandi hanya ditampilkan sekarang dan wajib diganti
                saat masuk berikutnya.
              </p>
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-emerald-800">NIS</dt>
                  <dd className="font-mono font-semibold">{accountCredentials.nis}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-emerald-800">
                    Kata sandi sementara
                  </dt>
                  <dd className="break-all font-mono font-semibold">
                    {accountCredentials.temporaryPassword}
                  </dd>
                </div>
              </dl>
            </div>
            <button
              type="button"
              onClick={() => setAccountCredentials(null)}
              className="shrink-0 rounded px-2 py-1 font-semibold hover:bg-emerald-100"
              aria-label="Tutup informasi akun"
            >
              Tutup
            </button>
          </div>
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari berdasarkan NIS atau Nama Siswa..."
            className="w-full max-w-sm rounded-lg border border-input bg-background px-3 py-1.5 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
          />
          <button
            type="submit"
            className="rounded-lg bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90"
          >
            Cari
          </button>
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                updateFilters("", selectedClass, 1);
              }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Reset
            </button>
          )}
        </form>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Filter Kelas:</span>
          <select
            value={selectedClass}
            onChange={(e) => handleClassFilterChange(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabel Siswa */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-foreground">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-5 py-3.5">NIS</th>
                <th className="px-5 py-3.5">Nama Siswa</th>
                <th className="px-5 py-3.5">JK</th>
                <th className="px-5 py-3.5">Kelas</th>
                <th className="px-5 py-3.5">Orang Tua / Wali</th>
                <th className="px-5 py-3.5">WhatsApp Ortu</th>
                <th className="px-5 py-3.5">Versi QR</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-8 text-center text-muted-foreground">
                    Tidak ada data siswa ditemukan.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/30">
                    <td className="px-5 py-3.5 font-mono font-medium text-foreground">{s.nis}</td>
                    <td className="px-5 py-3.5 font-semibold text-foreground">{s.full_name}</td>
                    <td className="px-5 py-3.5">{s.gender}</td>
                    <td className="px-5 py-3.5 font-medium">{s.classes?.name || "-"}</td>
                    <td className="px-5 py-3.5 text-muted-foreground">{s.parent_name || "-"}</td>
                    <td className="px-5 py-3.5 font-mono text-xs">{s.parent_phone || "-"}</td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-mono font-medium text-foreground">
                        v{s.qr_version || 1}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {s.active ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex justify-end gap-1.5 flex-wrap">
                        <ParentAccessControls
                          canQueueWa={s.wa_opt_in && Boolean(s.parent_phone)}
                          studentId={s.id}
                          studentName={s.full_name}
                        />
                        {s.auth_user_id ? (
                          <>
                            <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              {s.active ? "Akun siswa dibuat" : "Akun nonaktif"}
                            </span>
                            {s.active && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleResetStudentPassword(
                                    s.id,
                                    s.full_name,
                                  )
                                }
                                disabled={loading}
                                className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                              >
                                Reset sandi
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleCreateStudentAccount(s.id, s.full_name)}
                            disabled={loading || !s.active}
                            className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300"
                            title={!s.active ? "Aktifkan siswa terlebih dahulu" : "Buat login siswa dengan NIS"}
                          >
                            Buat akun siswa
                          </button>
                        )}
                        <button
                          onClick={() => handleReissueQr(s.id, s.full_name, s.qr_version || 1)}
                          title="Terbitkan ulang QR jika kartu hilang (kartu lama otomatis ditolak)"
                          className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          🔄 Terbitkan Ulang QR
                        </button>
                        <button
                          onClick={() => openEditModal(s)}
                          className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-muted"
                        >
                          Ubah
                        </button>
                        <button
                          onClick={() => handleToggleStatus(s.id, s.active, s.full_name)}
                          disabled={loading}
                          className={`rounded-md px-2 py-1 text-xs font-medium ${
                            s.active
                              ? "text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                              : "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                          }`}
                        >
                          {s.active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        <button
                          onClick={() => void handleDeleteStudent(s.id, s.full_name)}
                          disabled={loading}
                          className="rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/50"
                          title="Hapus permanen data siswa dan catatan terkait"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi Server-side */}
        <div className="flex items-center justify-between border-t border-border bg-card px-5 py-3 text-xs text-muted-foreground">
          <span>
            Menampilkan {students.length} dari total {totalCount} siswa (Halaman {currentPage} dari {totalPages})
          </span>
          <div className="flex gap-2">
            <button
              disabled={currentPage <= 1}
              onClick={() => updateFilters(search, selectedClass, currentPage - 1)}
              className="rounded-md border border-input bg-background px-3 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => updateFilters(search, selectedClass, currentPage + 1)}
              className="rounded-md border border-input bg-background px-3 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      </div>

      {/* Modal Tambah/Ubah Siswa */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {editingStudent ? "Ubah Data Siswa" : "Tambah Siswa Baru"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Nomor WhatsApp akan otomatis dinormalisasi ke format 62xxxxxxxxxx.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    NIS (Nomor Induk Siswa) *
                  </label>
                  <input
                    name="nis"
                    required
                    defaultValue={editingStudent?.nis || ""}
                    placeholder="Contoh: 2026001"
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">NISN</label>
                  <input
                    name="nisn"
                    defaultValue={editingStudent?.nisn || ""}
                    placeholder="Contoh: 0012345678"
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Nama Lengkap Siswa *
                </label>
                <input
                  name="full_name"
                  required
                  defaultValue={editingStudent?.full_name || ""}
                  placeholder="Nama sesuai akta"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Jenis Kelamin *
                  </label>
                  <select
                    name="gender"
                    required
                    defaultValue={editingStudent?.gender || "L"}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">Kelas *</label>
                  <select
                    name="class_id"
                    required={classes.length > 0}
                    disabled={classes.length === 0 || Boolean(classLoadError)}
                    defaultValue={editingStudent?.class_id || classes[0]?.id || ""}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                  >
                    {classes.length === 0 && (
                      <option value="">
                        {classLoadError ? "Kelas gagal dimuat" : "Belum ada kelas"}
                      </option>
                    )}
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {classes.length === 0 && !classLoadError && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Buat kelas terlebih dahulu di{" "}
                      <Link className="font-semibold underline" href="/kelas">
                        Manajemen Kelas
                      </Link>
                      .
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Nama Orang Tua / Wali
                </label>
                <input
                  name="parent_name"
                  defaultValue={editingStudent?.parent_name || ""}
                  placeholder="Nama ayah / ibu / wali"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Nomor WhatsApp Orang Tua *
                </label>
                <input
                  name="parent_phone"
                  required
                  defaultValue={editingStudent?.parent_phone || ""}
                  placeholder="08xxxxxxxxxx atau 62xxxxxxxxxx"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Otomatis dinormalisasi ke format internasional (contoh: 08123... menjadi 628123...).
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="wa_opt_in"
                  name="wa_opt_in"
                  value="true"
                  defaultChecked={editingStudent?.wa_opt_in ?? true}
                  className="rounded"
                />
                <label htmlFor="wa_opt_in" className="text-xs text-foreground cursor-pointer">
                  Aktifkan notifikasi otomatis WhatsApp untuk nomor ini
                </label>
              </div>

              <div className="mt-6 flex justify-end gap-3 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-lg border border-input bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading || classes.length === 0 || Boolean(classLoadError)}
                  className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : "Simpan Data Siswa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Impor CSV */}
      <StudentImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onSuccess={() => window.location.reload()}
      />

      {/* Modal Naik Kelas Massal */}
      <BulkPromoteModal
        isOpen={promoteModalOpen}
        onClose={() => setPromoteModalOpen(false)}
        classes={classes}
        students={students}
        onSuccess={() => window.location.reload()}
      />
    </div>
  );
}
