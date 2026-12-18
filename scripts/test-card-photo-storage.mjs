import assert from "node:assert/strict";
import {
  getAccountProfilePhotoPath,
  getStudentCardPhotoPath,
  isMissingStudentCardPhoto,
  STUDENT_CARD_PHOTOS_BUCKET,
} from "../src/lib/qr/card-photo-storage.ts";

assert.equal(STUDENT_CARD_PHOTOS_BUCKET, "student-card-photos");
assert.equal(
  getStudentCardPhotoPath("student-id"),
  "student-id/card-photo.jpg",
);
assert.equal(
  getAccountProfilePhotoPath("teacher-id"),
  "profiles/teacher-id/profile-photo.jpg",
);
assert.equal(isMissingStudentCardPhoto({ status: 404, message: "Not Found" }), true);
assert.equal(
  isMissingStudentCardPhoto({
    statusCode: "NoSuchKey",
    message: "Object not found",
  }),
  true,
);
assert.equal(
  isMissingStudentCardPhoto({ status: 403, message: "Access denied" }),
  false,
);

console.log("Student card photo storage tests passed.");
