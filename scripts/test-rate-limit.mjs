import assert from "node:assert/strict";
import {
  checkRateLimitByKey,
  getClientAddress,
} from "../src/lib/security/rate-limit.ts";

console.log("Menjalankan unit test rate limit...");

const key = `unit-test:${Date.now()}`;
const options = { limit: 2, windowMs: 1000 };
assert.deepEqual(checkRateLimitByKey(key, options, 1000), {
  allowed: true,
  retryAfterSeconds: 0,
});
assert.equal(checkRateLimitByKey(key, options, 1001).allowed, true);
assert.deepEqual(checkRateLimitByKey(key, options, 1100), {
  allowed: false,
  retryAfterSeconds: 1,
});
assert.equal(checkRateLimitByKey(key, options, 2000).allowed, true);

assert.equal(
  getClientAddress(new Headers({ "x-real-ip": "203.0.113.10" })),
  "203.0.113.10",
);
assert.equal(
  getClientAddress(
    new Headers({ "x-forwarded-for": "198.51.100.1, 203.0.113.2" }),
  ),
  "203.0.113.2",
);

console.log("PASS fixed window, reset, dan alamat proxy tepercaya");
