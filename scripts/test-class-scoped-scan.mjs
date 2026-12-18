import assert from "node:assert/strict";

const { withClassScope } = await import(
  "../src/lib/attendance/class-scoped-scan.ts"
);

const students = new Map([
  ["student-a", { id: "student-a", class_id: "class-a" }],
  ["student-b", { id: "student-b", class_id: "class-b" }],
]);
const repository = withClassScope(
  {
    async findStudent(studentId) {
      return students.get(studentId) ?? null;
    },
  },
  new Set(["class-a"]),
);

assert.deepEqual(await repository.findStudent("student-a"), {
  id: "student-a",
  class_id: "class-a",
});
assert.equal(await repository.findStudent("student-b"), null);
assert.equal(await repository.findStudent("missing"), null);

console.log("Semua tes pembatasan scan berdasarkan kelas lulus.");
