import assert from "node:assert/strict";
import {
  schoolAnnouncementSchema,
  studentGuardianContactSchema,
} from "../src/types/student-portal.ts";

const schoolWideAnnouncement = schoolAnnouncementSchema.parse({
  title: "Informasi ujian",
  body: "Ujian dimulai pukul 08.00.",
  kind: "announcement",
  target_class_id: "",
  due_date: "",
  published: true,
});
assert.equal(schoolWideAnnouncement.target_class_id, null);
assert.equal(schoolWideAnnouncement.due_date, null);
assert.equal(schoolWideAnnouncement.published, true);

const classTask = schoolAnnouncementSchema.parse({
  title: "Tugas matematika",
  body: "Kerjakan latihan halaman 10.",
  kind: "task",
  target_class_id: "9b20e22b-4dd1-4c64-bc12-f3232d5849f9",
  due_date: "2026-12-10",
  published: false,
});
assert.equal(classTask.due_date, "2026-12-10");
assert.equal(
  schoolAnnouncementSchema.safeParse({
    title: "Informasi",
    body: "Isi",
    kind: "announcement",
    target_class_id: "",
    due_date: "2026-12-10",
    published: true,
  }).success,
  false,
);
assert.equal(
  schoolAnnouncementSchema.safeParse({
    title: "Tugas",
    body: "Isi",
    kind: "task",
    target_class_id: "",
    due_date: "2026-02-30",
    published: true,
  }).success,
  false,
);

assert.deepEqual(
  studentGuardianContactSchema.parse({
    parent_name: "  Budi Santoso  ",
    parent_phone: "0812-3456-7890",
  }),
  {
    parent_name: "Budi Santoso",
    parent_phone: "6281234567890",
  },
);
assert.equal(
  studentGuardianContactSchema.parse({
    parent_name: "",
    parent_phone: "006281234567890",
  }).parent_phone,
  "6281234567890",
);
assert.equal(
  studentGuardianContactSchema.safeParse({
    parent_name: "",
    parent_phone: "nomor tidak valid",
  }).success,
  false,
);

console.log("Student portal validation tests passed");
