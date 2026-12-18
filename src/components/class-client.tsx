"use client";

import { useState } from "react";
import { saveClassAction, deleteClassAction } from "@/app/actions/master";
import type { Class, AcademicYear, Profile } from "@/types/database";

interface ClassClientProps {
  initialClasses: Array<
    Class & {
      academic_years?: AcademicYear | null;
      profiles?: Profile | null;
    }
  >;
  academicYears: AcademicYear[];
  teachers: Profile[];
}

export function ClassClient({
  initialClasses,
  academicYears,
  teachers,
}: ClassClientProps) {
  const homeroomTeachers = teachers.filter(
    (teacher) =>
      (teacher.role === "wali_kelas" || teacher.role === "guru") &&
      teacher.active,
  );
  const [classes, setClasses] = useState(initialClasses);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<Class | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const unassignedClassCount = classes.filter(
    (classItem) => !classItem.homeroom_teacher_id,
  ).length;

  const openAddModal = () => {
    setEditingClass(null);
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (c: Class) => {
    setEditingClass(c);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);
    if (editingClass) {
      formData.append("id", editingClass.id);
    }

    const res = await saveClassAction(formData);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Terjadi kesalahan");
    } else {
      setSuccess(res.message || "Berhasil disimpan");
      setModalOpen(false);
      window.location.reload();
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus kelas "${name}"?`)) return;
    setLoading(true);
    const res = await deleteClassAction(id);
    setLoading(false);
    if (!res.success) {
      alert(res.error);
    } else {
      setClasses((prev) => prev.filter((c) => c.id !== id));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Manajemen Kelas
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola data rombongan belajar, tingkat, dan penugasan kelas. Akun
            guru yang sama dapat ditugaskan ke beberapa kelas.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center justify-center rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90"
        >
          + Tambah Kelas
        </button>
      </div>

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          {success}
        </div>
      )}
      {unassignedClassCount > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="status"
        >
          {unassignedClassCount} kelas belum memiliki penanggung jawab. Pilih{" "}
          <strong>Ubah</strong> pada kelas yang sesuai, lalu tetapkan wali
          kelas atau guru aktif.
        </div>
      )}

      {/* Tabel Kelas */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-foreground">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-6 py-3.5">Nama Kelas</th>
                <th className="px-6 py-3.5">Tingkat</th>
                <th className="px-6 py-3.5">Tahun Ajaran</th>
                <th className="px-6 py-3.5">Guru / Wali Kelas</th>
                <th className="px-6 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {classes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">
                    Belum ada kelas yang terdaftar.
                  </td>
                </tr>
              ) : (
                classes.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="px-6 py-4 font-semibold text-foreground">{c.name}</td>
                    <td className="px-6 py-4">Tingkat {c.grade}</td>
                    <td className="px-6 py-4">{c.academic_years?.name || "-"}</td>
                    <td className="px-6 py-4">{c.profiles?.full_name || "Belum ditentukan"}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditModal(c)}
                          className="rounded-md px-2.5 py-1 text-xs font-medium text-primary hover:bg-muted"
                        >
                          Ubah
                        </button>
                        <button
                          onClick={() => handleDelete(c.id, c.name)}
                          className="rounded-md px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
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
      </div>

      {/* Modal Form Tambah/Ubah Kelas */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-lg">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {editingClass ? "Ubah Data Kelas" : "Tambah Kelas Baru"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Masukkan informasi detail rombongan belajar.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Nama Kelas (contoh: 7A, 8B)
                </label>
                <input
                  name="name"
                  required
                  defaultValue={editingClass?.name || ""}
                  placeholder="Misal: 7A"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">
                  Tingkat / Grade
                </label>
                <input
                  name="grade"
                  type="number"
                  required
                  min={1}
                  max={12}
                  defaultValue={editingClass?.grade || 7}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">
                  Tahun Ajaran
                </label>
                <select
                  name="academic_year_id"
                  required
                  defaultValue={editingClass?.academic_year_id || academicYears[0]?.id || ""}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                >
                  {academicYears.map((ay) => (
                    <option key={ay.id} value={ay.id}>
                      {ay.name} {ay.is_active ? "(Aktif)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">
                  Guru / Wali Kelas yang Ditugaskan
                </label>
                <select
                  name="homeroom_teacher_id"
                  defaultValue={editingClass?.homeroom_teacher_id || ""}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                >
                  <option value="">-- Belum Ditentukan --</option>
                  {homeroomTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}
                    </option>
                  ))}
                </select>
                {homeroomTeachers.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    Belum ada akun guru atau wali kelas aktif. Tambahkan atau
                    aktifkan akun terlebih dahulu di menu Guru.
                  </p>
                )}
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Untuk memberi guru akses ke beberapa kelas, pilih akun yang
                  sama pada setiap kelas yang menjadi tanggung jawabnya.
                </p>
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
                  {loading ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
