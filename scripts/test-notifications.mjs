import assert from "node:assert/strict";

process.env.WA_MOCK = "true";
const { sendMessage } = await import("../src/lib/wa/index.ts");
const { isCronAuthorized } = await import("../src/lib/wa/cron-auth.ts");
const { processPendingNotifications, normalizeIndonesianPhone } =
  await import("../src/lib/wa/process-queue.ts");
const { processAbsentAttendance } =
  await import("../src/lib/attendance/process-absences.ts");

function createQueueRepository(records) {
  const updates = new Map();
  return {
    updates,
    repository: {
      async listPending(limit) {
        return records.slice(0, limit);
      },
      async findRecipient() {
        return { parent_phone: "081234567890", wa_opt_in: true };
      },
      async update(id, values) {
        updates.set(id, { ...updates.get(id), ...values });
      },
    },
  };
}

function queueItem(id, overrides = {}) {
  return {
    id,
    student_id: `student-${id}`,
    type: "check_in",
    message: `Pesan ${id}`,
    attempts: 0,
    ...overrides,
  };
}

const originalConsoleInfo = console.info;
const mockLogs = [];
console.info = (...values) => mockLogs.push(values);
try {
  const items = Array.from({ length: 5 }, (_, index) =>
    queueItem(`message-${index + 1}`),
  );
  const { repository, updates } = createQueueRepository(items);
  const summary = await processPendingNotifications({
    repository,
    sender: { sendMessage },
    wait: async () => {},
    now: () => "2026-11-23T12:00:00.000Z",
  });

  assert.deepEqual(summary, { processed: 5, sent: 5, failed: 0 });
  assert.equal(mockLogs.length, 5);
  assert.equal(mockLogs[0][0], "[WA MOCK] Pesan tidak dikirim");
  assert.equal(mockLogs[0][1].phone, "6281234567890");
  assert.equal(updates.size, 5);
  for (const item of items) {
    assert.equal(updates.get(item.id)?.status, "sent");
    assert.equal(updates.get(item.id)?.attempts, 1);
    assert.equal(updates.get(item.id)?.last_error, null);
  }
  console.log("PASS mock mode mengirim lima pesan ke log dan menandai sent");
} finally {
  console.info = originalConsoleInfo;
}

{
  const items = Array.from({ length: 25 }, (_, index) =>
    queueItem(`capped-${index}`),
  );
  const { repository } = createQueueRepository(items);
  let sendCount = 0;
  const summary = await processPendingNotifications({
    repository: {
      ...repository,
      async listPending(limit) {
        assert.equal(limit, 20);
        return items.slice(0, limit);
      },
    },
    sender: {
      async sendMessage() {
        sendCount += 1;
      },
    },
    wait: async () => {},
  });
  assert.equal(summary.processed, 20);
  assert.equal(sendCount, 20);
  console.log("PASS satu pemanggilan memproses maksimal 20 baris");
}

{
  const item = queueItem("retry-me");
  const { repository, updates } = createQueueRepository([item]);
  const calls = [];
  const waits = [];
  const summary = await processPendingNotifications({
    repository,
    sender: {
      async sendMessage() {
        calls.push("attempt");
        throw new Error("Gateway tidak tersedia");
      },
    },
    wait: async (milliseconds) => waits.push(milliseconds),
    random: () => 0,
  });

  assert.deepEqual(summary, { processed: 1, sent: 0, failed: 1 });
  assert.equal(calls.length, 3);
  assert.equal(waits.length, 2);
  assert.equal(updates.get(item.id)?.status, "failed");
  assert.equal(updates.get(item.id)?.attempts, 3);
  assert.equal(updates.get(item.id)?.last_error, "Gateway tidak tersedia");
  console.log("PASS kegagalan mencoba tiga kali lalu menandai failed");
}

{
  const item = queueItem("opt-out");
  const { repository, updates } = createQueueRepository([item]);
  let sendCount = 0;
  const summary = await processPendingNotifications({
    repository: {
      ...repository,
      async findRecipient() {
        return { parent_phone: "081234567890", wa_opt_in: false };
      },
    },
    sender: {
      async sendMessage() {
        sendCount += 1;
      },
    },
    wait: async () => {},
  });
  assert.equal(summary.failed, 1);
  assert.equal(sendCount, 0);
  assert.match(updates.get(item.id)?.last_error, /tidak mengizinkan/i);
  console.log("PASS siswa tanpa opt-in dilewati");
}

{
  const previousSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "unit-test-cron-secret";
  assert.equal(
    isCronAuthorized(
      new Request("http://localhost/api/cron/process-notifications"),
    ),
    false,
  );
  assert.equal(
    isCronAuthorized(
      new Request("http://localhost/api/cron/process-notifications", {
        headers: { Authorization: "Bearer wrong-secret" },
      }),
    ),
    false,
  );
  assert.equal(
    isCronAuthorized(
      new Request("http://localhost/api/cron/process-notifications", {
        headers: { Authorization: "Bearer unit-test-cron-secret" },
      }),
    ),
    true,
  );
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
  console.log("PASS proteksi header CRON_SECRET");
}

assert.equal(normalizeIndonesianPhone("0812-3456-7890"), "6281234567890");
assert.equal(normalizeIndonesianPhone("+62 812 3456 7890"), "6281234567890");
console.log("PASS normalisasi nomor telepon Indonesia");

function createAbsenceRepository({ holiday = false, recorded = [] } = {}) {
  const students = [
    { id: "siswa-1", full_name: "Siswa Satu", wa_opt_in: true },
    { id: "siswa-2", full_name: "Siswa Dua", wa_opt_in: false },
  ];
  const inserted = [];
  const queued = [];
  return {
    inserted,
    queued,
    repository: {
      async findSettings() {
        return {
          clock_in_end: "09:00:00",
          school_days: [1, 2, 3, 4, 5],
          notify_on_absent: true,
          template_absent:
            "{nama_siswa} tidak hadir hari ini tanpa keterangan.",
        };
      },
      async isHoliday() {
        return holiday;
      },
      async listActiveStudents() {
        return students;
      },
      async listAttendanceStudentIds() {
        return recorded;
      },
      async insertAbsentAttendance(missing) {
        inserted.push(...missing.map((student) => student.id));
        return missing.map((student) => student.id);
      },
      async enqueueAbsentNotifications(notifications) {
        queued.push(...notifications);
      },
    },
  };
}

{
  const { repository, inserted } = createAbsenceRepository();
  const result = await processAbsentAttendance(
    repository,
    new Date("2026-11-29T04:30:00.000Z"),
  );
  assert.equal(result.skippedReason, "weekend");
  assert.equal(inserted.length, 0);
  console.log("PASS job alpa melewati hari Minggu");
}

{
  const { repository, inserted } = createAbsenceRepository({ holiday: true });
  const result = await processAbsentAttendance(
    repository,
    new Date("2026-11-23T04:30:00.000Z"),
  );
  assert.equal(result.skippedReason, "holiday");
  assert.equal(inserted.length, 0);
  console.log("PASS job alpa melewati hari libur");
}

{
  const { repository, inserted } = createAbsenceRepository({
    recorded: ["siswa-1"],
  });
  const result = await processAbsentAttendance(
    repository,
    new Date("2026-11-23T04:30:00.000Z"),
  );
  assert.deepEqual(inserted, ["siswa-2"]);
  assert.equal(result.created, 1);
  console.log("PASS job alpa tidak menimpa catatan yang sudah ada");
}

{
  const { repository, inserted, queued } = createAbsenceRepository();
  const result = await processAbsentAttendance(
    repository,
    new Date("2026-11-23T04:30:00.000Z"),
  );
  assert.equal(inserted.length, 2);
  assert.equal(result.created, 2);
  assert.deepEqual(queued, [
    {
      studentId: "siswa-1",
      message: "Siswa Satu tidak hadir hari ini tanpa keterangan.",
    },
  ]);
  console.log("PASS job alpa membuat catatan dan antrean sesuai opt-in");
}

console.log("Semua tes notifikasi lulus.");
