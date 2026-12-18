import type { NextRequest } from "next/server";
import { z } from "zod";
import { studentCardPhotoSchema } from "@/lib/qr/card-print-input";

const MAX_REQUEST_BYTES = 128_000;

export type PhotoUploadResult =
  | { photoDataUrl: string }
  | { error: string; status: 400 | 413 };

export async function readPhotoUpload(
  request: NextRequest,
): Promise<PhotoUploadResult> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    return { error: "Ukuran foto terlalu besar.", status: 413 };
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return { error: "Data foto tidak dapat dibaca.", status: 400 };
  }

  let rawBody = "";
  let receivedBytes = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      receivedBytes += value.byteLength;
      if (receivedBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return { error: "Ukuran foto terlalu besar.", status: 413 };
      }
      rawBody += decoder.decode(value, { stream: true });
    }
    rawBody += decoder.decode();
  } catch {
    return { error: "Data foto tidak dapat dibaca.", status: 400 };
  } finally {
    reader.releaseLock();
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { error: "Format data foto tidak valid.", status: 400 };
  }

  const parsedBody = z
    .object({ photoDataUrl: studentCardPhotoSchema })
    .safeParse(body);
  if (!parsedBody.success) {
    return {
      error: parsedBody.error.issues[0]?.message ?? "Data foto tidak valid.",
      status: 400,
    };
  }

  return { photoDataUrl: parsedBody.data.photoDataUrl };
}
