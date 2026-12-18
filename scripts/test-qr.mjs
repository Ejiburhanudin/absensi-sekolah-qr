import crypto from "node:crypto";
import assert from "node:assert/strict";

// Implementasi sign & verify murni untuk test runner cepat Node
function getSigningSecret() {
  return process.env.QR_SIGNING_SECRET || "dev_secret_key_for_testing_qr_attendance_2026_school_absensi";
}

function signPayload(studentId, qrVersion = 1) {
  const secret = getSigningSecret();
  const dataToSign = `v1.${studentId}.${qrVersion}`;
  const hmac = crypto.createHmac("sha256", secret).update(dataToSign).digest("base64url");
  return `${dataToSign}.${hmac}`;
}

function verifyPayload(raw, currentStudentVersion) {
  if (!raw || typeof raw !== "string") return { valid: false, error: "Payload kosong" };
  const parts = raw.split(".");
  if (parts.length !== 4) return { valid: false, error: "Format payload salah" };

  const [prefix, studentId, versionStr, providedHmac] = parts;
  if (prefix !== "v1") return { valid: false, error: "Bukan v1" };

  const version = parseInt(versionStr, 10);
  if (isNaN(version) || version < 1) return { valid: false, error: "Versi tidak valid" };

  const secret = getSigningSecret();
  const dataToSign = `v1.${studentId}.${versionStr}`;
  const expectedHmac = crypto.createHmac("sha256", secret).update(dataToSign).digest("base64url");

  const providedBuf = Buffer.from(providedHmac, "utf8");
  const expectedBuf = Buffer.from(expectedHmac, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false, error: "HMAC length mismatch" };
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, error: "HMAC invalid" };
  }

  if (typeof currentStudentVersion === "number" && version < currentStudentVersion) {
    return {
      valid: false,
      studentId,
      version,
      error: `Kartu QR versi ${version} telah usang (versi aktif: ${currentStudentVersion})`,
    };
  }

  return { valid: true, studentId, version };
}

console.log("Menjalankan Unit Test Sign & Verify QR Payload...");

const dummyStudentId = "c8942b10-6715-46aa-b2b9-e4d0932822a1";

// 1. Payload valid
const validV1 = signPayload(dummyStudentId, 1);
console.log("Contoh payload valid:", validV1);
const res1 = verifyPayload(validV1, 1);
assert.equal(res1.valid, true);
assert.equal(res1.studentId, dummyStudentId);
console.log("✅ 1. Payload valid berhasil diverifikasi");

// 2. Diubah 1 karakter ditolak
const tampered = validV1.slice(0, -1) + (validV1.slice(-1) === "x" ? "y" : "x");
const resTampered = verifyPayload(tampered, 1);
assert.equal(resTampered.valid, false);
console.log("✅ 2. Payload diubah 1 karakter ditolak (HMAC mismatch)");

// 3. Versi lama ditolak saat versi baru sudah terbit
const oldCard = signPayload(dummyStudentId, 1);
const resOld = verifyPayload(oldCard, 2);
assert.equal(resOld.valid, false);
assert.match(resOld.error, /telah usang/);
console.log("✅ 3. Versi lama (v1) otomatis ditolak ketika siswa memiliki versi 2");

// 4. Versi baru lolos
const newCard = signPayload(dummyStudentId, 2);
const resNew = verifyPayload(newCard, 2);
assert.equal(resNew.valid, true);
assert.equal(resNew.version, 2);
console.log("✅ 4. Versi baru (v2) lolos verifikasi");

console.log("\n🎉 SEMUA UNIT TEST QR BERHASIL (100% PASS)!\n");
