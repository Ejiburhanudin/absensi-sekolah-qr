import assert from "node:assert/strict";

const {
  attendancePercentage,
  createParentAccessToken,
  getSemesterRange,
  hashParentAccessToken,
  isParentAccessTokenActive,
  isParentAccessTokenFormatValid,
  listSchoolDates,
} = await import("../src/lib/parent-portal/core.ts");

const token = createParentAccessToken();
const hash = hashParentAccessToken(token);
assert.equal(Buffer.from(token, "base64url").byteLength, 32);
assert.match(token, /^[A-Za-z0-9_-]{43}$/);
assert.match(hash, /^[a-f0-9]{64}$/);
assert.notEqual(hash, token);
assert.equal(isParentAccessTokenFormatValid(token), true);
assert.equal(isParentAccessTokenFormatValid("not-a-token"), false);
console.log("PASS token portal memakai 32 byte acak dan hash SHA-256");

const now = new Date("2026-11-23T12:00:00.000Z");
assert.equal(
  isParentAccessTokenActive(
    { expires_at: "2026-12-01T00:00:00.000Z", revoked_at: null },
    now,
  ),
  true,
);
assert.equal(
  isParentAccessTokenActive(
    { expires_at: "2026-12-01T00:00:00.000Z", revoked_at: now.toISOString() },
    now,
  ),
  false,
);
assert.equal(
  isParentAccessTokenActive(
    { expires_at: "2026-01-01T00:00:00.000Z", revoked_at: null },
    now,
  ),
  false,
);
console.log("PASS token dicabut dan kedaluwarsa tidak aktif");

const schoolDates = listSchoolDates(
  "2026-11-01",
  "2026-11-30",
  [1, 2, 3, 4, 5],
  new Set(["2026-11-11"]),
);
assert.equal(schoolDates.length, 20);
const records = schoolDates.slice(0, 15).map((date) => ({
  date,
  status: "hadir",
}));
assert.equal(attendancePercentage(schoolDates, records), 75);
assert.deepEqual(
  getSemesterRange("2026-07-01", "2027-06-30", "2027-03-10"),
  { start: "2027-01-01", end: "2027-03-10" },
);
console.log("PASS persentase kalender sekolah dan batas semester");

{
  process.env.WA_MOCK = "true";
  const { sendMessage } = await import("../src/lib/wa/index.ts");
  const { processPendingNotifications } =
    await import("../src/lib/wa/process-queue.ts");
  const generatedToken = createParentAccessToken();
  const logs = [];
  const originalInfo = console.info;
  console.info = (...values) => logs.push(values);
  try {
    const updates = new Map();
    const summary = await processPendingNotifications({
      repository: {
        async listPending() {
          return [
            {
              id: "portal-message",
              student_id: "student-one",
              type: "parent_portal",
              message: "Tautan: {link}",
              attempts: 0,
            },
          ];
        },
        async findRecipient() {
          return { parent_phone: "6281234567890", wa_opt_in: true };
        },
        async update(id, values) {
          updates.set(id, values);
        },
      },
      sender: { sendMessage },
      prepareMessage: async (notification) =>
        notification.message.replace(
          "{link}",
          `https://school.example/p/${generatedToken}`,
        ),
      wait: async () => {},
    });

    assert.deepEqual(summary, { processed: 1, sent: 1, failed: 0 });
    assert.equal(updates.get("portal-message")?.status, "sent");
    assert.equal(logs.length, 1);
    assert.equal(JSON.stringify(logs).includes(generatedToken), false);
    assert.equal(JSON.stringify(logs).includes("/p/[TOKEN]"), true);
  } finally {
    console.info = originalInfo;
  }
}
console.log("PASS antrean WA hanya menyimpan placeholder dan log menyamarkan token");
