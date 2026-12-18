import assert from "node:assert/strict";
import { signPayload, verifyPayload } from "./index";

/**
 * Unit Test Modul QR Sign & Verify
 * Menjamin:
 * 1. Payload valid lolos verifikasi
 * 2. Payload diubah 1 karakter ditolak
 * 3. Versi lama ditolak saat versi baru sudah terbit
 */

export function runQrUnitTests() {
  const dummyStudentId = "c8942b10-6715-46aa-b2b9-e4d0932822a1";

  // Test 1: Payload valid lolos
  const validVersion1 = signPayload(dummyStudentId, 1);
  const verify1 = verifyPayload(validVersion1, 1);
  assert.equal(verify1.valid, true, "Payload valid harus lolos verifikasi");
  assert.equal(verify1.studentId, dummyStudentId);
  assert.equal(verify1.version, 1);

  // Test 2: Payload diubah 1 karakter ditolak (HMAC tampering)
  const tamperedPayload = validVersion1.slice(0, -1) + (validVersion1.slice(-1) === "a" ? "b" : "a");
  const verifyTampered = verifyPayload(tamperedPayload, 1);
  assert.equal(verifyTampered.valid, false, "Payload yang diubah 1 karakter harus ditolak");

  // Test 2b: Payload diubah student_id nya
  const alteredStudentId = validVersion1.replace(dummyStudentId, "c8942b10-6715-46aa-b2b9-e4d0932822a2");
  const verifyAlteredStudent = verifyPayload(alteredStudentId, 1);
  assert.equal(verifyAlteredStudent.valid, false, "Payload dengan student_id berbeda harus ditolak");

  // Test 3: Kartu versi lama otomatis ditolak setelah versi baru terbit
  const oldCard = signPayload(dummyStudentId, 1);
  const newVersion = 2; // Siswa sudah diterbitkan ulang versi 2
  const verifyOldCard = verifyPayload(oldCard, newVersion);
  assert.equal(verifyOldCard.valid, false, "Kartu versi lama harus ditolak");
  assert.match(
    verifyOldCard.error || "",
    /telah usang/i,
    "Pesan error harus menjelaskan kartu versi lama telah usang",
  );

  // Test 3b: Kartu versi baru (versi 2) lolos verifikasi
  const newCard = signPayload(dummyStudentId, newVersion);
  const verifyNewCard = verifyPayload(newCard, newVersion);
  assert.equal(verifyNewCard.valid, true, "Kartu versi baru harus lolos");
  assert.equal(verifyNewCard.version, 2);

  return { success: true, message: "Semua skenario unit test QR lolos!" };
}
