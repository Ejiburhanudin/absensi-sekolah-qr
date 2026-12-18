import assert from "node:assert/strict";
import {
  createCorrectionRequestSchema,
  isCorrectionStatusChange,
  markCorrectionRequestsReadSchema,
  reviewCorrectionRequestSchema,
} from "../src/types/attendance-corrections.ts";

const request = {
  attendance_id: "c8942b10-6715-46aa-b2b9-e4d0932822a1",
  requested_status: "izin",
  reason: "Saya sakit dan surat keterangan sudah diserahkan.",
};

assert.equal(createCorrectionRequestSchema.safeParse(request).success, true);
assert.equal(
  createCorrectionRequestSchema.safeParse({
    ...request,
    reason: "Sakit",
  }).success,
  false,
);
assert.equal(
  createCorrectionRequestSchema.safeParse({
    ...request,
    requested_status: "invalid",
  }).success,
  false,
);
assert.equal(isCorrectionStatusChange("alpa", "hadir"), true);
assert.equal(isCorrectionStatusChange("hadir", "hadir"), false);
assert.equal(
  reviewCorrectionRequestSchema.safeParse({
    request_id: request.attendance_id,
    decision: "approved",
    admin_response: "Disetujui.",
  }).success,
  true,
);
assert.equal(
  reviewCorrectionRequestSchema.safeParse({
    request_id: request.attendance_id,
    decision: "pending",
  }).success,
  false,
);
assert.equal(
  markCorrectionRequestsReadSchema.safeParse({
    request_ids: [request.attendance_id],
  }).success,
  true,
);
assert.equal(
  markCorrectionRequestsReadSchema.safeParse({ request_ids: [] }).success,
  false,
);

console.log("Attendance correction tests passed");
