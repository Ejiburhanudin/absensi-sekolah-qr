import assert from "node:assert/strict";
import { studentCorrectionHistoryQuerySchema } from "../src/types/student-correction-history.ts";

assert.deepEqual(studentCorrectionHistoryQuerySchema.parse({}), {
  status: "all",
  page: 1,
});
assert.deepEqual(
  studentCorrectionHistoryQuerySchema.parse({
    status: "approved",
    page: "3",
  }),
  { status: "approved", page: 3 },
);
assert.equal(
  studentCorrectionHistoryQuerySchema.safeParse({ status: "unknown" }).success,
  false,
);
assert.equal(
  studentCorrectionHistoryQuerySchema.safeParse({ page: "0" }).success,
  false,
);
assert.equal(
  studentCorrectionHistoryQuerySchema.safeParse({
    page: "1",
    status: ["pending", "approved"],
  }).success,
  false,
);

console.log("Student correction history query tests passed");
