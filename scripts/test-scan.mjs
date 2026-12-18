import assert from "node:assert/strict";
import { processScan } from "../src/lib/attendance/scan.ts";
import { signPayload, verifyPayload } from "../src/lib/qr/index.ts";

const knownStudentId = "c8942b10-6715-46aa-b2b9-e4d0932822a1";
const unknownStudentId = "d8942b10-6715-46aa-b2b9-e4d0932822a1";
const validPayload = signPayload(knownStudentId, 1);
const scanTimeOnTime = new Date("2026-11-23T23:50:00.000Z");
const scanTimeLate = new Date("2026-11-24T01:10:00.000Z");
const scanTimeCheckOut = new Date("2026-11-24T08:00:00.000Z");

function createRepository(options = {}) {
  const writes = {
    checkIns: [],
    checkOuts: [],
    logs: [],
    notifications: [],
  };
  const student =
    options.student === undefined
      ? {
          id: knownStudentId,
          full_name: "Siswa Uji",
          parent_name: "Orang Tua Uji",
          class_id: "class-7a",
          wa_opt_in: true,
          qr_version: 1,
          active: true,
        }
      : options.student;

  const repository = {
    async findStudent(studentId) {
      assert.equal(studentId, options.expectedStudentId || knownStudentId);
      return student;
    },
    async findSettings() {
      return {
        clock_in_start: "06:30",
        late_after: "07:00",
        clock_in_end: "09:00",
        clock_out_start: "14:00",
        school_days: [1, 2, 3, 4, 5],
        notify_on_check_in: true,
        notify_on_check_out: true,
        template_check_in:
          "Yth. Orang tua/wali {nama_ortu}, {nama_siswa} ({kelas}) hadir pukul {jam}.",
        template_late:
          "Yth. Orang tua/wali {nama_ortu}, {nama_siswa} ({kelas}) terlambat pukul {jam}.",
        template_check_out: "{nama_siswa} pulang pukul {jam}.",
      };
    },
    async isHoliday() {
      return options.holiday ?? false;
    },
    async findAttendance() {
      return options.attendance ?? null;
    },
    async findClassName() {
      return "7A";
    },
    async insertCheckIn(input) {
      writes.checkIns.push(input);
    },
    async updateCheckOut(attendanceId, timestamp) {
      writes.checkOuts.push({ attendanceId, timestamp });
    },
    async insertCheckOut(input) {
      writes.checkOuts.push(input);
    },
    async writeScanLog(input) {
      writes.logs.push(input);
    },
    async enqueueNotification(input) {
      writes.notifications.push(input);
    },
  };

  return { repository, writes };
}

async function runCase(name, callback) {
  await callback();
  console.log(`PASS ${name}`);
}

await runCase("check-in tepat waktu", async () => {
  const { repository, writes } = createRepository();
  const result = await processScan(
    { payload: validPayload, deviceLabel: "Gerbang Utama" },
    { repository, verifyPayload, now: scanTimeOnTime },
  );

  assert.equal(result.result, "ok");
  assert.equal(result.data?.status, "Hadir");
  assert.equal(writes.checkIns[0]?.status, "hadir");
  assert.equal(writes.logs[0]?.result, "ok");
  assert.equal(writes.notifications[0]?.type, "check_in");
  assert.equal(writes.logs[0]?.raw_payload_hash.length, 64);
  assert.notEqual(writes.logs[0]?.raw_payload_hash, validPayload);
});

await runCase("check-in terlambat", async () => {
  const { repository, writes } = createRepository();
  const result = await processScan(
    { payload: validPayload, deviceLabel: "Gerbang Utama" },
    { repository, verifyPayload, now: scanTimeLate },
  );

  assert.equal(result.result, "ok");
  assert.equal(result.data?.status, "Terlambat");
  assert.equal(writes.checkIns[0]?.status, "terlambat");
  assert.equal(writes.notifications[0]?.type, "check_in");
});

await runCase(
  "scan kedua menjadi duplikat tanpa perubahan absensi",
  async () => {
    const { repository, writes } = createRepository({
      attendance: {
        id: "attendance-1",
        check_in_at: "2026-11-24T00:45:00+07:00",
        check_out_at: null,
      },
    });
    const result = await processScan(
      { payload: validPayload, deviceLabel: "Gerbang Utama" },
      { repository, verifyPayload, now: scanTimeOnTime },
    );

    assert.equal(result.result, "duplicate");
    assert.equal(writes.checkIns.length, 0);
    assert.equal(writes.checkOuts.length, 0);
    assert.equal(writes.logs[0]?.result, "duplicate");
    assert.equal(writes.notifications.length, 0);
  },
);

await runCase("check-out memperbarui absensi yang ada", async () => {
  const { repository, writes } = createRepository({
    attendance: {
      id: "attendance-1",
      check_in_at: "2026-11-24T00:45:00+07:00",
      check_out_at: null,
    },
  });
  const result = await processScan(
    { payload: validPayload, deviceLabel: "Gerbang Utama" },
    { repository, verifyPayload, now: scanTimeCheckOut },
  );

  assert.equal(result.result, "ok");
  assert.equal(result.data?.status, "Pulang");
  assert.equal(writes.checkOuts[0]?.attendanceId, "attendance-1");
  assert.equal(writes.logs[0]?.result, "ok");
  assert.equal(writes.notifications[0]?.type, "check_out");
});

await runCase("tanda tangan QR salah", async () => {
  const { repository, writes } = createRepository();
  const invalidPayload = `${validPayload.slice(0, -1)}${validPayload.endsWith("x") ? "y" : "x"}`;
  const result = await processScan(
    { payload: invalidPayload, deviceLabel: "Gerbang Utama" },
    { repository, verifyPayload, now: scanTimeOnTime },
  );

  assert.equal(result.result, "invalid_signature");
  assert.equal(writes.logs[0]?.result, "invalid_signature");
  assert.equal(writes.logs[0]?.student_id, null);
  assert.equal(writes.checkIns.length, 0);
});

await runCase("siswa tidak dikenal", async () => {
  const { repository, writes } = createRepository({
    student: null,
    expectedStudentId: unknownStudentId,
  });
  const result = await processScan(
    {
      payload: signPayload(unknownStudentId, 1),
      deviceLabel: "Gerbang Utama",
    },
    { repository, verifyPayload, now: scanTimeOnTime },
  );

  assert.equal(result.result, "unknown_student");
  assert.equal(writes.logs[0]?.result, "unknown_student");
  assert.equal(writes.logs[0]?.student_id, null);
});

await runCase(
  "hari libur menolak absensi dan tetap mencatat scan",
  async () => {
    const { repository, writes } = createRepository({ holiday: true });
    const result = await processScan(
      { payload: validPayload, deviceLabel: "Gerbang Utama" },
      { repository, verifyPayload, now: scanTimeOnTime },
    );

    assert.equal(result.result, "holiday");
    assert.equal(writes.checkIns.length, 0);
    assert.equal(writes.logs[0]?.result, "outside_hours");
    assert.equal(writes.notifications.length, 0);
  },
);

console.log("Semua 7 skenario API scan lulus.");
