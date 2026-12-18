"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import {
  deleteStudentPhoto,
  saveStudentPhoto,
} from "@/lib/qr/profile-photo-client";

interface StudentQrCardProps {
  studentId: string;
  fullName: string;
  nis: string;
  className: string;
  schoolName: string;
}

export function StudentQrCard({
  studentId,
  fullName,
  nis,
  className,
  schoolName,
}: StudentQrCardProps) {
  const [qrUnavailable, setQrUnavailable] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [savedPhotoStatus, setSavedPhotoStatus] = useState<
    "unknown" | "available" | "missing"
  >("unknown");
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const initials = fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    setPhotoError("");
    setIsSavingPhoto(true);
    try {
      const dataUrl = await saveStudentPhoto(studentId, file);
      setPhotoDataUrl(dataUrl);
      setSavedPhotoStatus("available");
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Foto tidak dapat diproses.",
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const handlePhotoDelete = async () => {
    setPhotoError("");
    setIsSavingPhoto(true);
    try {
      await deleteStudentPhoto(studentId);
      setPhotoDataUrl("");
      setSavedPhotoStatus("missing");
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Gagal menghapus foto kartu.",
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const hasPhoto = Boolean(photoDataUrl) || savedPhotoStatus === "available";
  const photoSource =
    photoDataUrl ||
    (savedPhotoStatus === "missing"
      ? undefined
      : `/api/students/${studentId}/card-photo`);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          <Printer className="h-4 w-4" />
          Cetak kartu
        </button>
      </div>

      <article
        style={{
          printColorAdjust: "exact",
          WebkitPrintColorAdjust: "exact",
        }}
        className="relative mx-auto flex aspect-[85.6/54] w-full max-w-[760px] flex-col overflow-hidden rounded-xl border border-dashed border-violet-300 bg-white text-slate-900 shadow-md print:mx-0 print:h-[54mm] print:w-[85.6mm] print:aspect-auto print:rounded-none print:shadow-none"
      >
        <header className="relative flex h-[30%] flex-col justify-center bg-[#38206f] px-[4%] text-white">
          <p className="truncate text-[clamp(9px,2.4vw,16px)] font-extrabold uppercase tracking-[0.12em]">
            {schoolName}
          </p>
          <p className="mt-1 text-[clamp(6px,1.4vw,10px)] font-semibold tracking-[0.2em] text-violet-100">
            KARTU ABSEN SISWA
          </p>
          <span className="absolute inset-x-0 bottom-0 h-1 bg-[#d63384]" />
        </header>

        <div className="flex min-h-0 flex-1 items-center gap-[2%] px-[3%] py-[2%]">
          <div className="flex aspect-square w-[18%] min-w-[64px] max-w-[144px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-violet-800 bg-violet-100 text-2xl font-bold text-violet-900 shadow-sm">
            {photoSource ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoSource}
                alt={`Foto ${fullName}`}
                onLoad={() => setSavedPhotoStatus("available")}
                onError={() => setSavedPhotoStatus("missing")}
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-[3%]">
            <div>
              <p className="text-[clamp(6px,1.2vw,9px)] font-bold uppercase tracking-wide text-violet-800">
                Nama siswa
              </p>
              <p className="line-clamp-2 text-[clamp(12px,2vw,20px)] leading-tight font-extrabold text-[#20143b]">
                {fullName}
              </p>
            </div>
            <div className="flex gap-[8%]">
              <div>
                <p className="text-[clamp(5px,1vw,8px)] font-bold uppercase text-slate-500">
                  NIS
                </p>
                <p className="truncate text-[clamp(7px,1.4vw,11px)] font-bold text-slate-800">
                  {nis}
                </p>
              </div>
              <div>
                <p className="text-[clamp(5px,1vw,8px)] font-bold uppercase text-slate-500">
                  Kelas
                </p>
                <p className="truncate text-[clamp(7px,1.4vw,11px)] font-bold text-slate-800">
                  {className}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center rounded-md border border-violet-100 bg-white p-1 shadow-sm">
            {qrUnavailable ? (
              <p className="max-w-24 text-center text-xs text-red-700 print:hidden">
                QR belum dapat dimuat.
              </p>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/qr/${studentId}`}
                alt={`Kode QR absensi untuk ${fullName}`}
                width={224}
                height={224}
                onError={() => setQrUnavailable(true)}
                className="h-[clamp(56px,18vw,136px)] w-[clamp(56px,18vw,136px)] object-contain"
              />
            )}
            <span className="text-[clamp(5px,0.9vw,8px)] font-semibold text-violet-800">
              SCAN ABSENSI
            </span>
          </div>
        </div>

        <footer className="flex h-[11%] items-center justify-between border-t-2 border-[#d63384] bg-[#38206f] px-[3%] text-[clamp(5px,1vw,8px)] font-semibold text-white">
          <span className="truncate">
            {nis} · {className}
          </span>
          <span className="shrink-0 text-fuchsia-200">✂ Garis Potong</span>
        </footer>
      </article>

      <section className="mx-auto max-w-[760px] rounded-lg border border-border bg-card p-4 print:hidden">
        <label className="block text-sm font-semibold text-foreground">
          Foto pada kartu (opsional)
          <input
            accept="image/jpeg,image/png,image/webp"
            disabled={isSavingPhoto}
            className="mt-2 block w-full cursor-pointer text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-violet-800 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-violet-900 disabled:opacity-50"
            onChange={(event) => void handlePhotoChange(event)}
            type="file"
          />
        </label>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Foto tersimpan permanen dan otomatis terlihat di kartu admin serta
          akun siswa.
        </p>
        {isSavingPhoto && (
          <p className="mt-2 text-sm text-violet-800">Menyimpan foto...</p>
        )}
        {hasPhoto && (
          <button
            type="button"
            disabled={isSavingPhoto}
            onClick={() => void handlePhotoDelete()}
            className="mt-2 text-sm font-semibold text-red-700 hover:underline disabled:opacity-50"
          >
            Hapus foto
          </button>
        )}
        {photoError && (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {photoError}
          </p>
        )}
      </section>

      <p className="text-center text-xs text-muted-foreground print:hidden">
        Foto tersimpan permanen dan digunakan bersama pada profil serta kartu
        QR siswa.
      </p>
    </div>
  );
}
