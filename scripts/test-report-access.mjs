import assert from "node:assert/strict";

const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "TEST_WALI_A_ACCESS_TOKEN",
  "TEST_CLASS_B_ID",
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(
    `Isi environment test akses laporan berikut: ${missing.join(", ")}`,
  );
}

const response = await fetch(
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/report_monthly_students`,
  {
    method: "POST",
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${process.env.TEST_WALI_A_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_year: 2026,
      p_month: 11,
      p_class_id: process.env.TEST_CLASS_B_ID,
      p_status: null,
    }),
  },
);

assert.equal(
  response.status,
  403,
  `Wali kelas A seharusnya ditolak untuk kelas B; status aktual ${response.status}.`,
);
console.log("PASS RPC laporan bulanan menolak wali kelas A untuk kelas B.");
