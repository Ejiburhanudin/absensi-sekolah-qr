import assert from "node:assert/strict";

const {
  buildScanAnnouncement,
  isExpectedSpeechSynthesisCancellation,
} = await import("../src/lib/attendance/scan-announcement.ts");

assert.equal(isExpectedSpeechSynthesisCancellation("canceled"), true);
assert.equal(isExpectedSpeechSynthesisCancellation("interrupted"), true);
assert.equal(isExpectedSpeechSynthesisCancellation("synthesis-failed"), false);

assert.equal(
  buildScanAnnouncement({
    tone: "success",
    status: "Hadir",
    title: "Hadir tepat waktu",
    message: "Siswa hadir tepat waktu.",
    studentName: "Eji Burhanudin",
  }),
  "Eji Burhanudin, hadir tepat waktu.",
);

assert.equal(
  buildScanAnnouncement({
    tone: "warning",
    status: "Terlambat",
    title: "Tercatat terlambat",
    message: "Siswa hadir terlambat.",
    studentName: "Eji Burhanudin",
  }),
  "Eji Burhanudin, tercatat terlambat.",
);

assert.equal(
  buildScanAnnouncement({
    tone: "warning",
    title: "Scan duplikat",
    message: "Siswa sudah tercatat hadir hari ini.",
    studentName: "Eji Burhanudin",
  }),
  "Eji Burhanudin, pemindaian duplikat. Siswa sudah tercatat hadir hari ini.",
);

assert.equal(
  buildScanAnnouncement({
    tone: "success",
    status: "Pulang",
    title: "Berhasil tercatat",
    message: "Pemindaian pulang berhasil.",
    studentName: "Eji Burhanudin",
  }),
  "Eji Burhanudin, telah tercatat pulang.",
);

assert.equal(
  buildScanAnnouncement({
    tone: "pending",
    title: "Tersimpan, menunggu sinkronisasi",
    message: "Belum diverifikasi.",
    studentName: "Eji Burhanudin",
  }),
  "Eji Burhanudin, scan tersimpan dan menunggu verifikasi server.",
);

assert.equal(
  buildScanAnnouncement({
    tone: "error",
    title: "Scan tidak berhasil",
    message: "QR tidak valid.",
  }),
  null,
);

console.log("Semua tes pengumuman suara scan lulus.");
