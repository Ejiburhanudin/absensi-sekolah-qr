import { resizeStudentPhoto } from "@/lib/qr/resize-photo";
import { notifyProfilePhotoUpdated } from "@/lib/qr/profile-photo-events";

async function getPhotoError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const result = (await response.json()) as { error?: unknown };
    return typeof result.error === "string"
      ? result.error
      : fallback;
  } catch {
    return "Server mengembalikan respons foto yang tidak valid.";
  }
}

export async function saveProfilePhoto(
  ownerId: string,
  endpoint: string,
  file: File,
): Promise<string> {
  const dataUrl = await resizeStudentPhoto(file);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ photoDataUrl: dataUrl }),
  });
  if (!response.ok) {
    throw new Error(await getPhotoError(response, "Gagal menyimpan foto."));
  }

  notifyProfilePhotoUpdated(ownerId, dataUrl);
  return dataUrl;
}

export async function deleteProfilePhoto(
  ownerId: string,
  endpoint: string,
): Promise<void> {
  const response = await fetch(endpoint, { method: "DELETE" });
  if (!response.ok) {
    throw new Error(await getPhotoError(response, "Gagal menghapus foto."));
  }

  notifyProfilePhotoUpdated(ownerId, null);
}

export function saveStudentPhoto(
  studentId: string,
  file: File,
): Promise<string> {
  return saveProfilePhoto(
    studentId,
    `/api/students/${studentId}/card-photo`,
    file,
  );
}

export function deleteStudentPhoto(studentId: string): Promise<void> {
  return deleteProfilePhoto(
    studentId,
    `/api/students/${studentId}/card-photo`,
  );
}
