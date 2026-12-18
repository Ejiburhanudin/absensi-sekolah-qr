import crypto from "node:crypto";

/**
 * Modul QR Signing & Verification
 * Berjalan HANYA di server.
 * Format payload: v1.<student_id>.<qr_version>.<hmac_sha256_base64url>
 * QR TIDAK berisi NIS atau data pribadi apa pun demi privasi & keamanan.
 */

function getSigningSecret(): string {
  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("QR_SIGNING_SECRET tidak dikonfigurasi di environment!");
    }
    // Fallback secret untuk development / test
    return "dev_secret_key_for_testing_qr_attendance_2026_school_absensi";
  }
  return secret;
}

export function signPayload(studentId: string, qrVersion: number = 1): string {
  if (!studentId) {
    throw new Error("studentId wajib diisi untuk signPayload");
  }

  const secret = getSigningSecret();
  const dataToSign = `v1.${studentId}.${qrVersion}`;

  const hmac = crypto
    .createHmac("sha256", secret)
    .update(dataToSign)
    .digest("base64url");

  return `${dataToSign}.${hmac}`;
}

export interface VerifyResult {
  valid: boolean;
  studentId?: string;
  version?: number;
  error?: string;
}

export function verifyPayload(
  raw: string,
  currentStudentVersion?: number,
): VerifyResult {
  if (!raw || typeof raw !== "string") {
    return { valid: false, error: "Payload kosong atau tidak valid" };
  }

  const parts = raw.split(".");
  if (parts.length !== 4) {
    return { valid: false, error: "Format payload QR tidak sesuai (harus 4 bagian)" };
  }

  const [versionPrefix, studentId, versionStr, providedHmac] = parts;

  if (versionPrefix !== "v1") {
    return { valid: false, error: `Prefix protokol tidak didukung: ${versionPrefix}` };
  }

  const version = parseInt(versionStr, 10);
  if (isNaN(version) || version < 1) {
    return { valid: false, error: "Versi QR tidak valid" };
  }

  const secret = getSigningSecret();
  const dataToSign = `v1.${studentId}.${versionStr}`;
  const expectedHmac = crypto
    .createHmac("sha256", secret)
    .update(dataToSign)
    .digest("base64url");

  const providedBuf = Buffer.from(providedHmac, "utf8");
  const expectedBuf = Buffer.from(expectedHmac, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false, error: "Tanda tangan digital (HMAC) tidak cocok" };
  }

  const isMatch = crypto.timingSafeEqual(providedBuf, expectedBuf);
  if (!isMatch) {
    return { valid: false, error: "Tanda tangan digital (HMAC) tidak valid" };
  }

  // Jika currentStudentVersion dicek dan kartu yang discan adalah versi lebih lama
  if (
    typeof currentStudentVersion === "number" &&
    version < currentStudentVersion
  ) {
    return {
      valid: false,
      studentId,
      version,
      error: `Kartu QR versi ${version} telah usang. Siswa telah diterbitkan kartu baru (versi ${currentStudentVersion}).`,
    };
  }

  return {
    valid: true,
    studentId,
    version,
  };
}
