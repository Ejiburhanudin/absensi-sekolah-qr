import assert from "node:assert/strict";
import { studentLoginEmail } from "../src/lib/students/login.ts";
import { loginSchema } from "../src/types/auth.ts";

const nis = "2026001";
const alias = studentLoginEmail(nis);

assert.equal(alias, studentLoginEmail(` ${nis} `));
assert.notEqual(alias, nis);
assert.ok(alias.endsWith("@login.absensi.invalid"));
assert.notEqual(alias, studentLoginEmail("2026002"));
assert.equal(loginSchema.safeParse({ identifier: nis, password: "pass123" }).success, true);
assert.equal(
  loginSchema.safeParse({
    identifier: "siswa@sekolah.sch.id",
    password: "pass123",
  }).success,
  true,
);
assert.equal(loginSchema.safeParse({ identifier: "", password: "pass123" }).success, false);
assert.equal(
  loginSchema.safeParse({
    identifier: "a".repeat(65),
    password: "pass123",
  }).success,
  false,
);

console.log("Student login tests passed");
