import assert from "node:assert/strict";

const requiredEnvironment = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TEST_WALI_A_ACCESS_TOKEN",
  "TEST_CLASS_B_ATTENDANCE_ID",
  "TEST_RLS_DISPOSABLE_FIXTURE",
];
const missing = requiredEnvironment.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(
    `Isi environment test RLS berikut untuk menjalankan tes: ${missing.join(", ")}`,
  );
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const waliAccessToken = process.env.TEST_WALI_A_ACCESS_TOKEN;
const attendanceId = process.env.TEST_CLASS_B_ATTENDANCE_ID;
assert.equal(
  process.env.TEST_RLS_DISPOSABLE_FIXTURE,
  "true",
  "Tes PATCH memerlukan TEST_RLS_DISPOSABLE_FIXTURE=true dan baris absensi disposable.",
);

async function getRow(table, query) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/${table}?${new URLSearchParams(query)}`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    },
  );
  assert.equal(response.ok, true, `Gagal membaca fixture ${table}.`);
  const rows = await response.json();
  assert.equal(rows.length, 1, `Fixture ${table} harus tepat satu baris.`);
  return rows[0];
}

const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
  headers: {
    apikey: anonKey,
    Authorization: `Bearer ${waliAccessToken}`,
  },
});
assert.equal(authResponse.ok, true, "Access token wali kelas A tidak valid.");
const waliUser = await authResponse.json();

const attendance = await getRow("attendance", {
  id: `eq.${attendanceId}`,
  select: "id,note,student_id",
});
const student = await getRow("students", {
  id: `eq.${attendance.student_id}`,
  select: "class_id",
});
const classRow = await getRow("classes", {
  id: `eq.${student.class_id}`,
  select: "homeroom_teacher_id",
});
assert.ok(
  classRow.homeroom_teacher_id &&
    classRow.homeroom_teacher_id !== waliUser.id,
  "Fixture absensi harus milik kelas binaan wali kelas B.",
);

const response = await fetch(
  `${supabaseUrl}/rest/v1/attendance?id=eq.${encodeURIComponent(attendanceId)}`,
  {
    method: "PATCH",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${waliAccessToken}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({ note: attendance.note }),
  },
);
const responseBody = await response.text();
let updatedRows = [];
if (responseBody) {
  try {
    updatedRows = JSON.parse(responseBody);
  } catch {
    throw new Error("Respons RLS tidak berisi JSON yang valid.");
  }
}

if (response.ok && Array.isArray(updatedRows) && updatedRows.length > 0) {
  const restoreResponse = await fetch(
    `${supabaseUrl}/rest/v1/attendance?id=eq.${encodeURIComponent(attendanceId)}`,
    {
      method: "PATCH",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ note: attendance.note }),
    },
  );
  assert.equal(restoreResponse.ok, true, "Gagal memulihkan fixture RLS.");
}

assert.ok(
  response.status === 401 ||
    response.status === 403 ||
    (response.ok && Array.isArray(updatedRows) && updatedRows.length === 0),
  "RLS gagal: wali kelas A dapat mengubah absensi kelas B.",
);
console.log("PASS direct PATCH wali kelas A ke absensi kelas B ditolak RLS.");
