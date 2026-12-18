import assert from "node:assert/strict";
import { cardPrintInputSchema } from "../src/lib/qr/card-print-input.ts";

const classId = "00000000-0000-4000-8000-000000000001";
const studentId = "00000000-0000-4000-8000-000000000002";
const validJpeg = "data:image/jpeg;base64,/9j/2Q==";

const withoutPhoto = cardPrintInputSchema.parse({ classId });
assert.deepEqual(withoutPhoto.photos, {});

const withPhoto = cardPrintInputSchema.parse({
  studentIds: [studentId],
  photos: { [studentId]: validJpeg },
});
assert.equal(withPhoto.photos[studentId], validJpeg);

assert.equal(
  cardPrintInputSchema.safeParse({
    studentIds: [studentId],
    photos: { [studentId]: "data:image/jpeg;base64,ZmFrZQ==" },
  }).success,
  false,
);
assert.equal(
  cardPrintInputSchema.safeParse({
    classId,
    studentIds: [studentId],
  }).success,
  false,
);
assert.equal(
  cardPrintInputSchema.safeParse({
    studentIds: [studentId],
    photos: { "bukan-uuid": validJpeg },
  }).success,
  false,
);
assert.equal(
  cardPrintInputSchema.safeParse({
    studentIds: [studentId],
    photos: { [studentId]: `${validJpeg}${"A".repeat(120_000)}` },
  }).success,
  false,
);

console.log("Card print input validation tests passed.");
