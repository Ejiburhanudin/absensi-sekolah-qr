"use client";

import { useState, type ChangeEvent } from "react";
import {
  deleteProfilePhoto,
  saveProfilePhoto,
} from "@/lib/qr/profile-photo-client";

export function ProfilePhotoUploader({
  ownerId,
  endpoint,
  fullName,
  helperText,
}: {
  ownerId: string;
  endpoint: string;
  fullName: string;
  helperText: string;
}) {
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [photoAvailable, setPhotoAvailable] = useState(false);
  const [photoMissing, setPhotoMissing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const initials = fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  const photoSource =
    photoDataUrl || (photoMissing ? undefined : endpoint);

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    setPhotoError("");
    setIsSaving(true);
    try {
      const dataUrl = await saveProfilePhoto(ownerId, endpoint, file);
      setPhotoDataUrl(dataUrl);
      setPhotoAvailable(true);
      setPhotoMissing(false);
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Foto tidak dapat diproses.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePhotoDelete() {
    setPhotoError("");
    setIsSaving(true);
    try {
      await deleteProfilePhoto(ownerId, endpoint);
      setPhotoDataUrl("");
      setPhotoAvailable(false);
      setPhotoMissing(true);
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Gagal menghapus foto.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <div className="relative flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-blue-100 text-3xl font-bold text-blue-800 shadow-md ring-1 ring-border dark:border-slate-900 dark:bg-blue-950 dark:text-blue-200">
        {photoSource && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoSource}
            alt={`Foto profil ${fullName}`}
            onLoad={() => {
              setPhotoAvailable(true);
              setPhotoMissing(false);
            }}
            onError={() => {
              setPhotoAvailable(false);
              setPhotoMissing(true);
            }}
            className={`absolute inset-0 h-full w-full object-cover ${
              photoAvailable ? "opacity-100" : "opacity-0"
            }`}
          />
        )}
        {!photoAvailable && initials}
      </div>

      <div className="w-full min-w-0">
        <p className="text-sm font-semibold text-foreground">Foto profil</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Unggah foto JPEG, PNG, atau WebP. {helperText}
        </p>
        <label className="mt-3 block text-sm font-medium text-foreground">
          {photoAvailable ? "Ganti foto" : "Pilih foto"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isSaving}
            onChange={(event) => void handlePhotoChange(event)}
            className="mt-2 block w-full cursor-pointer text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary-foreground hover:file:opacity-90 disabled:opacity-50"
          />
        </label>
        {isSaving && (
          <p className="mt-2 text-sm text-muted-foreground">
            Menyimpan perubahan foto...
          </p>
        )}
        {photoAvailable && (
          <button
            type="button"
            disabled={isSaving}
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
      </div>
    </div>
  );
}
