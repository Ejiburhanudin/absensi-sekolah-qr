import assert from "node:assert/strict";

const { saveManualAttendanceBatch } = await import(
  "../src/lib/attendance/manual.ts"
);
const { buildClassAttendanceOverview } = await import(
  "../src/lib/attendance/class-analytics.ts"
);
const { isAttendanceClockOrderValid } = await import(
  "../src/lib/attendance/settings.ts"
);

for (const settings of [
  {
    clock_in_start: "13:00",
    late_after: "14:00",
    clock_in_end: "15:00",
    clock_out_start: "16:00",
  },
  {
    clock_in_start: "00:00",
    late_after: "00:01",
    clock_in_end: "00:02",
    clock_out_start: "00:03",
  },
  {
    clock_in_start: "20:00",
    late_after: "21:00",
    clock_in_end: "22:00",
    clock_out_start: "23:59",
  },
]) {
  assert.equal(isAttendanceClockOrderValid(settings), true);
}
assert.equal(
  isAttendanceClockOrderValid({
    clock_in_start: "15:00",
    late_after: "14:00",
    clock_in_end: "16:00",
    clock_out_start: "17:00",
  }),
  false,
);

{
  const entries = Array.from({ length: 30 }, (_, index) => ({
    student_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    status: "hadir",
    note: "",
  }));
  const calls = [];
  const saved = await saveManualAttendanceBatch({
    entries,
    date: "2026-11-23",
    recordedBy: "00000000-0000-4000-8000-000000000001",
    existingAttendance: [],
    repository: {
      async upsert(records) {
        calls.push(records);
      },
    },
  });

  assert.equal(saved, 30);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].length, 30);
  assert.ok(calls[0].every((record) => record.source === "manual"));
  assert.ok(
    calls[0].every(
      (record) => record.recorded_by === "00000000-0000-4000-8000-000000000001",
    ),
  );
  console.log("PASS satu aksi menyimpan 30 siswa sekaligus");
}

{
  const calls = [];
  await assert.rejects(
    saveManualAttendanceBatch({
      entries: [
        {
          student_id: "00000000-0000-4000-8000-000000000001",
          status: "izin",
          note: "   ",
        },
      ],
      date: "2026-11-23",
      recordedBy: "00000000-0000-4000-8000-000000000002",
      existingAttendance: [
        {
          student_id: "00000000-0000-4000-8000-000000000001",
          status: "alpa",
        },
      ],
      repository: {
        async upsert(records) {
          calls.push(records);
        },
      },
    }),
    /Catatan wajib diisi/,
  );
  assert.equal(calls.length, 0);
  console.log("PASS koreksi alpa ke izin/sakit wajib menyertakan catatan");
}

{
  const students = [
    { id: "siswa-1", full_name: "Siswa Satu" },
    { id: "siswa-2", full_name: "Siswa Dua" },
  ];
  const records = [
    { student_id: "siswa-1", date: "2026-11-20", status: "alpa" },
    { student_id: "siswa-1", date: "2026-11-23", status: "alpa" },
    { student_id: "siswa-1", date: "2026-11-24", status: "alpa" },
    { student_id: "siswa-2", date: "2026-11-20", status: "alpa" },
    { student_id: "siswa-2", date: "2026-11-23", status: "hadir" },
    { student_id: "siswa-2", date: "2026-11-24", status: "alpa" },
  ];
  const overview = buildClassAttendanceOverview({
    students,
    records,
    today: "2026-11-24",
    monthStart: "2026-11-01",
    schoolDays: [1, 2, 3, 4, 5],
    holidayDates: [],
  });

  assert.deepEqual(overview.consecutiveAbsenceIds, ["siswa-1"]);
  console.log("PASS deteksi tiga alpa mengabaikan akhir pekan");
}

console.log("Semua tes absensi manual dan ringkasan kelas lulus.");
