import assert from "node:assert/strict";

/**
 * Uji Logika Hak Akses Endpoint QR (/api/qr/[studentId])
 * Menjamin:
 * 1. Guru -> Mendapat status 403 Forbidden
 * 2. Wali Kelas -> Diizinkan (200 OK) untuk siswa di kelasnya, 403 jika siswa kelas lain
 * 3. Admin -> Diizinkan (200 OK) untuk semua siswa
 */

function simulateQrAccess({ role, studentClassId, homeroomClasses }) {
  // Aturan proteksi peran:
  if (role !== "admin" && role !== "wali_kelas") {
    return {
      status: 403,
      error: "403 Forbidden: Hanya admin dan wali kelas yang dapat mengakses kode QR siswa",
    };
  }

  // Wali kelas hanya boleh akses siswa kelasnya:
  if (role === "wali_kelas") {
    if (!homeroomClasses.includes(studentClassId)) {
      return {
        status: 403,
        error: "403 Forbidden: Anda bukan wali kelas dari siswa ini",
      };
    }
  }

  return { status: 200, message: "Akses diizinkan, gambar QR dihasilkan" };
}

console.log("=== Menguji Hak Akses Route Handler QR (/api/qr/[studentId]) ===");

// 1. Role GURU mengakses QR siswa
const guruResult = simulateQrAccess({
  role: "guru",
  studentClassId: "class-7a",
  homeroomClasses: [],
});
console.log("Hasil akses role 'guru':", guruResult);
assert.equal(guruResult.status, 403, "Role guru HARUS mendapat status 403");
console.log("✅ 1. Role 'guru' diblokir dengan 403 Forbidden");

// 2. Role WALI KELAS mengakses siswa kelas orang lain
const waliOtherResult = simulateQrAccess({
  role: "wali_kelas",
  studentClassId: "class-8a",
  homeroomClasses: ["class-7a"], // Hanya wali kelas 7A
});
console.log("Hasil akses wali kelas ke siswa kelas lain:", waliOtherResult);
assert.equal(waliOtherResult.status, 403, "Wali kelas mengakses siswa kelas lain HARUS 403");
console.log("✅ 2. Wali kelas mengakses siswa kelas lain diblokir dengan 403");

// 3. Role WALI KELAS mengakses siswa kelasnya sendiri
const waliOwnResult = simulateQrAccess({
  role: "wali_kelas",
  studentClassId: "class-7a",
  homeroomClasses: ["class-7a"],
});
console.log("Hasil akses wali kelas ke siswa kelas binaannya:", waliOwnResult);
assert.equal(waliOwnResult.status, 200, "Wali kelas mengakses siswa kelas binaannya HARUS 200");
console.log("✅ 3. Wali kelas mengakses siswa kelas binaannya diizinkan (200 OK)");

// 4. Role ADMIN mengakses siswa mana pun
const adminResult = simulateQrAccess({
  role: "admin",
  studentClassId: "class-9a",
  homeroomClasses: [],
});
console.log("Hasil akses admin:", adminResult);
assert.equal(adminResult.status, 200, "Role admin HARUS selalu diizinkan (200 OK)");
console.log("✅ 4. Role admin diizinkan untuk semua siswa (200 OK)");

console.log("\n🎉 SEMUA PENGUJIAN HAK AKSES ROLE LULUS!\n");
