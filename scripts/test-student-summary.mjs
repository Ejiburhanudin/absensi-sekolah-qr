import assert from "node:assert/strict";
import { summarizeStudentAttendance } from "../src/lib/attendance/student-summary.ts";

const summary = summarizeStudentAttendance([
  "hadir",
  "hadir",
  "terlambat",
  "izin",
  "alpa",
]);

assert.equal(summary.total, 5);
assert.equal(summary.present, 3);
assert.equal(summary.attendanceRate, 60);
assert.equal(summary.counts.hadir, 2);
assert.equal(summary.counts.terlambat, 1);
assert.equal(summary.counts.izin, 1);
assert.equal(summary.counts.sakit, 0);
assert.equal(summary.counts.alpa, 1);

const emptySummary = summarizeStudentAttendance([]);
assert.equal(emptySummary.total, 0);
assert.equal(emptySummary.attendanceRate, 0);

console.log("Student attendance summary tests passed");
