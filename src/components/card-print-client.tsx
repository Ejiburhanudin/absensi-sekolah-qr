"use client";

import { useState, type ChangeEvent } from "react";
import type { Class, Student } from "@/types/database";
import { resizeStudentPhoto } from "@/lib/qr/resize-photo";

interface CardPrintClientProps {
  classes: Class[];
  students: Array<Student & { classes?: Class | null }>;
  schoolName: string;
}

export function CardPrintClient({
  classes,
  students,
  schoolName,
}: CardPrintClientProps) {
  const [printMode, setPrintMode] = useState<"class" | "all" | "selected">("class");
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || "");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [previewStudent, setPreviewStudent] = useState<
    (Student & { classes?: Class | null }) | null
  >(students[0] || null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [missingPhotoIds, setMissingPhotoIds] = useState<
    Record<string, boolean>
  >({});
  const [photoError, setPhotoError] = useState("");
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  const filteredStudents =
    printMode === "class"
      ? students.filter((s) => s.class_id === selectedClassId)
      : printMode === "selected"
        ? students.filter((s) => selectedStudentIds.includes(s.id))
        : students;

  const handleToggleSelectStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleSelectAllInClass = (checked: boolean) => {
    const classStudentIds = students
      .filter((s) => s.class_id === selectedClassId)
      .map((s) => s.id);

    if (checked) {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...classStudentIds])));
    } else {
      setSelectedStudentIds((prev) => prev.filter((id) => !classStudentIds.includes(id)));
    }
  };

  const getPdfUrl = () => {
    if (printMode === "class") {
      return `/api/cards/pdf?classId=${encodeURIComponent(selectedClassId)}`;
    }
    if (printMode === "selected") {
      return `/api/cards/pdf?studentIds=${encodeURIComponent(selectedStudentIds.join(","))}`;
    }
    return `/api/cards/pdf`;
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !previewStudent) return;

    setPhotoError("");
    setIsSavingPhoto(true);
    try {
      const dataUrl = await resizeStudentPhoto(file);
      const response = await fetch(
        `/api/students/${previewStudent.id}/card-photo`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photoDataUrl: dataUrl }),
        },
      );
      if (!response.ok) {
        let message = "Gagal menyimpan foto kartu.";
        try {
          const result = (await response.json()) as { error?: string };
          if (result.error) message = result.error;
        } catch {
          message = "Server mengembalikan respons foto yang tidak valid.";
        }
        throw new Error(message);
      }
      setPhotos((current) => ({ ...current, [previewStudent.id]: dataUrl }));
      setMissingPhotoIds((current) => ({
        ...current,
        [previewStudent.id]: false,
      }));
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Foto tidak dapat diproses.",
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const handlePhotoDelete = async () => {
    if (!previewStudent) return;
    setPhotoError("");
    setIsSavingPhoto(true);
    try {
      const response = await fetch(
        `/api/students/${previewStudent.id}/card-photo`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        let message = "Gagal menghapus foto kartu.";
        try {
          const result = (await response.json()) as { error?: string };
          if (result.error) message = result.error;
        } catch {
          message = "Server mengembalikan respons foto yang tidak valid.";
        }
        throw new Error(message);
      }
      setPhotos((current) => {
        const next = { ...current };
        delete next[previewStudent.id];
        return next;
      });
      setMissingPhotoIds((current) => ({
        ...current,
        [previewStudent.id]: true,
      }));
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Gagal menghapus foto kartu.",
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const previewPhoto = previewStudent ? photos[previewStudent.id] : undefined;
  const previewPhotoMissing = previewStudent
    ? missingPhotoIds[previewStudent.id]
    : true;
  const hasPreviewPhoto =
    Boolean(previewPhoto) || previewPhotoMissing === false;
  const previewInitials =
    previewStudent?.full_name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() ?? "";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Cetak Kartu Identitas Siswa
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cetak kartu absensi fisik ukuran standar CR80 (85.6 x 54 mm) format A4 dengan garis potong.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Kontrol Pilihan Cetak (Kiri 2 Kolom) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Card Mode Seleksi */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              1. Pilih Lingkup Siswa
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label
                className={`flex cursor-pointer flex-col rounded-lg border p-3.5 transition ${
                  printMode === "class"
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="printMode"
                    value="class"
                    checked={printMode === "class"}
                    onChange={() => setPrintMode("class")}
                    className="accent-primary"
                  />
                  <span className="font-semibold text-foreground">Per Kelas</span>
                </div>
                <span className="mt-1 text-xs">Cetak seluruh siswa dalam 1 rombel</span>
              </label>

              <label
                className={`flex cursor-pointer flex-col rounded-lg border p-3.5 transition ${
                  printMode === "all"
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="printMode"
                    value="all"
                    checked={printMode === "all"}
                    onChange={() => setPrintMode("all")}
                    className="accent-primary"
                  />
                  <span className="font-semibold text-foreground">Semua Siswa</span>
                </div>
                <span className="mt-1 text-xs">Cetak seluruh siswa aktif sekolah</span>
              </label>

              <label
                className={`flex cursor-pointer flex-col rounded-lg border p-3.5 transition ${
                  printMode === "selected"
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="printMode"
                    value="selected"
                    checked={printMode === "selected"}
                    onChange={() => setPrintMode("selected")}
                    className="accent-primary"
                  />
                  <span className="font-semibold text-foreground">Pilih Satuan</span>
                </div>
                <span className="mt-1 text-xs">Centang siswa tertentu saja</span>
              </label>
            </div>

            {/* Dropdown Kelas jika mode per kelas atau pilih satuan */}
            {(printMode === "class" || printMode === "selected") && (
              <div className="mt-4 border-t border-border pt-4">
                <label className="block text-xs font-semibold uppercase text-muted-foreground">
                  Pilih Rombongan Belajar / Kelas:
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => {
                    setSelectedClassId(e.target.value);
                    const firstStudent = students.find((s) => s.class_id === e.target.value);
                    if (firstStudent) setPreviewStudent(firstStudent);
                  }}
                  className="mt-1.5 w-full max-w-sm rounded-lg border border-input bg-background p-2 text-sm text-foreground shadow-xs outline-none focus:ring-2 focus:ring-ring/40"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name} (Tingkat {c.grade})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Daftar Siswa yang akan dicetak */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Konfirmasi Siswa ({filteredStudents.length} Siswa Siap Cetak)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Klik nama siswa untuk melihat pratinjau kartu di panel samping.
                </p>
              </div>

              {printMode === "selected" && (
                <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    onChange={(e) => handleSelectAllInClass(e.target.checked)}
                    className="rounded"
                  />
                  <span>Pilih Semua di Kelas Ini</span>
                </label>
              )}
            </div>

            <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-border">
              {filteredStudents.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Tidak ada siswa yang dipilih.
                </p>
              ) : (
                filteredStudents.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setPreviewStudent(s)}
                    className={`flex items-center justify-between p-2.5 rounded-lg text-xs cursor-pointer transition ${
                      previewStudent?.id === s.id
                        ? "bg-primary/10 text-primary font-semibold"
                        : "hover:bg-muted/40 text-foreground"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {printMode === "selected" && (
                        <input
                          type="checkbox"
                          checked={selectedStudentIds.includes(s.id)}
                          onChange={() => handleToggleSelectStudent(s.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="rounded"
                        />
                      )}
                      <span className="font-mono text-muted-foreground">{s.nis}</span>
                      <span className="font-medium text-foreground">{s.full_name}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        v{s.qr_version || 1}
                      </span>
                      <span className="text-muted-foreground">{s.classes?.name || "Kelas"}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Tombol Cetak PDF */}
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border pt-4">
              <span className="text-xs text-muted-foreground">
                Format: Kertas A4 (8-10 kartu CR80 per lembar lengkap dengan garis potong).
              </span>
              <a
                href={getPdfUrl()}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={filteredStudents.length === 0}
                className={`inline-flex items-center justify-center gap-2 rounded-lg bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition hover:opacity-90 ${
                  filteredStudents.length === 0 ? "pointer-events-none opacity-50" : ""
                }`}
              >
                🖨️ Buka & Cetak Dokumen PDF
              </a>
            </div>
          </div>
        </div>

        {/* Panel Kanan: Pratinjau Fisik Kartu Siswa (CR80) */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Pratinjau Kartu CR80 (85.6 x 54 mm)
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Tampilan proporsional kartu sebelum dicetak ke kertas A4.
            </p>

            {previewStudent ? (
              <div className="mt-4 flex flex-col items-center">
                <div
                  id="card-cr80-preview"
                  className="relative flex aspect-[85.6/54] w-full max-w-[380px] flex-col overflow-hidden rounded-xl border border-dashed border-violet-300 bg-white text-slate-900 shadow-md"
                >
                  <header className="relative flex h-[30%] flex-col justify-center bg-[#38206f] px-4 text-white">
                    <p className="truncate text-[clamp(9px,2.4vw,13px)] font-extrabold uppercase tracking-[0.12em]">
                      {schoolName}
                    </p>
                    <p className="mt-0.5 text-[clamp(6px,1.4vw,8px)] font-semibold tracking-[0.2em] text-violet-100">
                      KARTU ABSEN SISWA
                    </p>
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-[#d63384]" />
                  </header>

                  <div className="flex min-h-0 flex-1 items-center gap-2 px-3 py-2">
                    <div className="flex aspect-square w-[18%] min-w-[64px] max-w-[108px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-violet-800 bg-violet-100 text-lg font-bold text-violet-900 shadow-sm">
                      {previewPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={previewPhoto}
                          alt={`Foto ${previewStudent.full_name}`}
                          className="h-full w-full object-cover"
                        />
                      ) : previewPhotoMissing ? (
                        previewInitials
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/students/${previewStudent.id}/card-photo`}
                          alt={`Foto ${previewStudent.full_name}`}
                          onLoad={() =>
                            setMissingPhotoIds((current) => ({
                              ...current,
                              [previewStudent.id]: false,
                            }))
                          }
                          onError={() =>
                            setMissingPhotoIds((current) => ({
                              ...current,
                              [previewStudent.id]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div>
                        <p className="text-[clamp(6px,1.35vw,8px)] font-bold uppercase tracking-wide text-violet-800">
                          Nama siswa
                        </p>
                        <p className="line-clamp-2 text-[clamp(10px,4vw,16px)] leading-tight font-extrabold text-[#20143b]">
                          {previewStudent.full_name}
                        </p>
                      </div>
                      <div className="flex gap-3">
                        <div>
                          <p className="text-[clamp(5px,1.2vw,7px)] font-bold uppercase text-slate-500">
                            NIS
                          </p>
                          <p className="truncate text-[clamp(7px,1.6vw,10px)] font-bold text-slate-800">
                            {previewStudent.nis}
                          </p>
                        </div>
                        <div>
                          <p className="text-[clamp(5px,1.2vw,7px)] font-bold uppercase text-slate-500">
                            Kelas
                          </p>
                          <p className="truncate text-[clamp(7px,1.6vw,10px)] font-bold text-slate-800">
                            {previewStudent.classes?.name || "Kelas"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex w-[20%] shrink-0 flex-col items-center rounded-md border border-violet-100 bg-white p-1 shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/qr/${previewStudent.id}`}
                        alt={`QR absensi ${previewStudent.full_name}`}
                        className="aspect-square w-full object-contain"
                      />
                      <span className="text-[clamp(5px,1vw,7px)] font-semibold text-violet-800">
                        SCAN · V{previewStudent.qr_version || 1}
                      </span>
                    </div>
                  </div>

                  <footer className="flex h-[11%] items-center justify-between border-t-2 border-[#d63384] bg-[#38206f] px-3 text-[clamp(5px,1.2vw,7px)] font-semibold text-white">
                    <span className="truncate">
                      {previewStudent.nis} · {previewStudent.classes?.name || "Kelas"}
                    </span>
                    <span className="shrink-0 text-fuchsia-200">
                      ✂ Garis Potong
                    </span>
                  </footer>
                </div>

                <div className="mt-4 w-full rounded-lg border border-border bg-muted/30 p-3">
                  <label className="block text-xs font-semibold text-foreground">
                    Foto siswa (opsional)
                    <input
                      accept="image/jpeg,image/png,image/webp"
                      disabled={isSavingPhoto}
                      className="mt-2 block w-full cursor-pointer text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-violet-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-violet-900 disabled:opacity-50"
                      onChange={(event) => void handlePhotoChange(event)}
                      type="file"
                    />
                  </label>
                  <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                    Foto disimpan permanen dan akan terlihat di akun siswa.
                  </p>
                  {isSavingPhoto && (
                    <p className="mt-2 text-xs text-violet-800">
                      Menyimpan foto...
                    </p>
                  )}
                  {hasPreviewPhoto && (
                    <button
                      type="button"
                      disabled={isSavingPhoto}
                      onClick={() => void handlePhotoDelete()}
                      className="mt-2 text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
                    >
                      Hapus foto dari kartu
                    </button>
                  )}
                  {photoError && (
                    <p
                      role="alert"
                      className="mt-2 text-xs font-medium text-red-700"
                    >
                      {photoError}
                    </p>
                  )}
                </div>

                <div className="mt-4 rounded-lg bg-muted/40 p-3 text-center text-xs text-muted-foreground w-full">
                  <p>Foto kartu tersinkron untuk admin dan pemilik akun.</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    QR ditandatangani server dan dapat dipindai dengan kamera
                    smartphone.
                  </p>
                </div>
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Pilih siswa untuk melihat pratinjau kartu.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
