"use client";

import { useState } from "react";
import { bulkPromoteStudentsAction } from "@/app/actions/master";
import type { Class, Student } from "@/types/database";

interface BulkPromoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: Class[];
  students: Student[];
  onSuccess: () => void;
}

export function BulkPromoteModal({
  isOpen,
  onClose,
  classes,
  students,
  onSuccess,
}: BulkPromoteModalProps) {
  const [sourceClassId, setSourceClassId] = useState(classes[0]?.id || "");
  const [targetClassId, setTargetClassId] = useState(classes[1]?.id || "");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentClassStudents = students.filter(
    (s) => s.class_id === sourceClassId && s.active,
  );

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedStudentIds(currentClassStudents.map((s) => s.id));
    } else {
      setSelectedStudentIds([]);
    }
  };

  const handleToggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handlePromote = async () => {
    if (!sourceClassId || !targetClassId) {
      setError("Pilih kelas asal dan kelas tujuan");
      return;
    }

    if (sourceClassId === targetClassId) {
      setError("Kelas asal dan tujuan tidak boleh sama");
      return;
    }

    if (selectedStudentIds.length === 0) {
      setError("Pilih minimal satu siswa untuk dipindahkan");
      return;
    }

    const sourceName = classes.find((c) => c.id === sourceClassId)?.name;
    const targetName = classes.find((c) => c.id === targetClassId)?.name;

    const confirmMsg = `Konfirmasi pemindahan: Pindahkan ${selectedStudentIds.length} siswa dari kelas ${sourceName} ke kelas ${targetName}?`;
    if (!confirm(confirmMsg)) return;

    setLoading(true);
    setError(null);

    const res = await bulkPromoteStudentsAction({
      source_class_id: sourceClassId,
      target_class_id: targetClassId,
      student_ids: selectedStudentIds,
    });

    setLoading(false);

    if (!res.success) {
      setError(res.error || "Gagal memproses naik kelas");
    } else {
      alert(res.message);
      onSuccess();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-border bg-card p-6 shadow-xl">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Naik Kelas / Pindah Kelas Massal
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Pindahkan seluruh atau sebagian siswa dari satu rombongan belajar ke rombongan belajar lain.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold uppercase text-muted-foreground">
              Kelas Asal
            </label>
            <select
              value={sourceClassId}
              onChange={(e) => {
                setSourceClassId(e.target.value);
                setSelectedStudentIds([]);
              }}
              className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name} (Tingkat {c.grade})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-muted-foreground">
              Kelas Tujuan
            </label>
            <select
              value={targetClassId}
              onChange={(e) => setTargetClassId(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name} (Tingkat {c.grade})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Daftar Siswa yang Dipilih */}
        <div className="mt-4 flex-1 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-border pb-2 text-xs">
            <span className="font-semibold text-foreground">
              Daftar Siswa Aktif di Kelas Asal ({currentClassStudents.length})
            </span>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  currentClassStudents.length > 0 &&
                  selectedStudentIds.length === currentClassStudents.length
                }
                onChange={(e) => handleSelectAll(e.target.checked)}
                className="rounded"
              />
              <span>Pilih Semua</span>
            </label>
          </div>

          <div className="mt-2 flex-1 overflow-y-auto max-h-56 divide-y divide-border rounded-lg border border-border">
            {currentClassStudents.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Tidak ada siswa aktif di kelas ini.
              </p>
            ) : (
              currentClassStudents.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center gap-3 p-2 text-xs hover:bg-muted/40 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedStudentIds.includes(s.id)}
                    onChange={() => handleToggleStudent(s.id)}
                    className="rounded"
                  />
                  <span className="font-mono text-muted-foreground">{s.nis}</span>
                  <span className="font-medium text-foreground">{s.full_name}</span>
                </label>
              ))
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
          <span className="text-xs text-muted-foreground">
            {selectedStudentIds.length} siswa terpilih
          </span>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-input bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handlePromote}
              disabled={loading || selectedStudentIds.length === 0}
              className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Memindahkan..." : "Konfirmasi Pindah Kelas"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
