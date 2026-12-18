import assert from "node:assert/strict";
import { studentAttendanceFilterSchema } from "../src/types/student-attendance-filter.ts";

assert.deepEqual(
  studentAttendanceFilterSchema.parse({
    from: "2026-01-01",
    to: "2026-01-31",
  }),
  { from: "2026-01-01", to: "2026-01-31" },
);
assert.deepEqual(
  studentAttendanceFilterSchema.parse({ from: "", to: "" }),
  { from: undefined, to: undefined },
);
assert.equal(
  studentAttendanceFilterSchema.safeParse({
    from: "2026-02-01",
    to: "2026-01-31",
  }).success,
  false,
);
assert.equal(
  studentAttendanceFilterSchema.safeParse({ from: "2026-02-30" }).success,
  false,
);

console.log("Student attendance date filter tests passed");
