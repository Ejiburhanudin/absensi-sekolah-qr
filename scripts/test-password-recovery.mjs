import assert from "node:assert/strict";

import {
  passwordRecoverySchema,
  passwordResetRequestSchema,
  publicLoginContentSchema,
} from "../src/types/password-recovery.ts";

assert.equal(
  passwordResetRequestSchema.safeParse({ email: "guru@sekolah.sch.id" })
    .success,
  true,
);
assert.equal(
  passwordResetRequestSchema.safeParse({ email: "90001" }).success,
  false,
);

const recovery = {
  code: "valid-recovery-code",
  password: "kata-sandi-baru-yang-kuat",
  confirmation: "kata-sandi-baru-yang-kuat",
};
assert.equal(passwordRecoverySchema.safeParse(recovery).success, true);
assert.equal(
  passwordRecoverySchema.safeParse({
    ...recovery,
    confirmation: "kata-sandi-berbeda",
  }).success,
  false,
);
assert.equal(
  passwordRecoverySchema.safeParse({
    ...recovery,
    password: "pendek",
    confirmation: "pendek",
  }).success,
  false,
);

assert.equal(
  publicLoginContentSchema.safeParse({
    system_info: "Informasi sistem",
    cookie_policy: "Kebijakan cookie",
  }).success,
  true,
);
assert.equal(
  publicLoginContentSchema.safeParse({
    system_info: " ",
    cookie_policy: "Kebijakan cookie",
  }).success,
  false,
);

console.log("Password recovery and public login content tests passed.");
