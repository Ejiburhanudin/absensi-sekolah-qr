import assert from "node:assert/strict";
import { isOwnStudentQrRequest } from "../src/lib/qr/student-access.ts";

const linkedStudentId = "8a9e3a18-8638-4ed0-91a6-f5297a40b6d2";
assert.equal(
  isOwnStudentQrRequest(linkedStudentId, linkedStudentId),
  true,
);
assert.equal(
  isOwnStudentQrRequest(
    "594b8429-7096-42c3-9328-4bf8e457665a",
    linkedStudentId,
  ),
  false,
);
assert.equal(isOwnStudentQrRequest(linkedStudentId, null), false);
assert.equal(isOwnStudentQrRequest(linkedStudentId, undefined), false);

console.log("Student QR ownership tests passed");
