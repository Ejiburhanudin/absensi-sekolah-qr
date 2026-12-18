import assert from "node:assert/strict";

const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TEST_ADMIN_ACCESS_TOKEN",
  "TEST_AUDIT_STUDENT_ID",
  "TEST_AUDIT_ATTENDANCE_ID",
  "TEST_AUDIT_PARENT_TOKEN_ID",
  "TEST_AUDIT_DISPOSABLE_FIXTURE",
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(`Environment tes audit belum lengkap: ${missing.join(", ")}`);
}
assert.equal(
  process.env.TEST_AUDIT_DISPOSABLE_FIXTURE,
  "true",
  "Gunakan fixture disposable dan TEST_AUDIT_DISPOSABLE_FIXTURE=true.",
);

const baseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
assert.ok(
  ["localhost", "127.0.0.1", "::1"].includes(baseUrl.hostname),
  "Tes audit hanya boleh dijalankan pada Supabase lokal.",
);

const apiKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const adminToken = process.env.TEST_ADMIN_ACCESS_TOKEN;
const serviceToken = process.env.SUPABASE_SERVICE_ROLE_KEY;
const studentId = process.env.TEST_AUDIT_STUDENT_ID;
const attendanceId = process.env.TEST_AUDIT_ATTENDANCE_ID;
const startedAt = new Date(Date.now() - 5000).toISOString();

async function request(path, { method = "GET", body, service = false } = {}) {
  const headers = {
    apikey: service ? serviceToken : apiKey,
    Authorization: `Bearer ${service ? serviceToken : adminToken}`,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method === "PATCH") headers.Prefer = "return=representation";
  const response = await fetch(new URL(`/rest/v1/${path}`, baseUrl), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Respons Supabase tidak valid untuk ${method} ${path}.`);
    }
  }
  return { response, data };
}

async function getOne(table, query, service = true) {
  const { response, data } = await request(
    `${table}?${new URLSearchParams(query)}`,
    { service },
  );
  assert.equal(response.ok, true, `Gagal membaca fixture ${table}.`);
  assert.equal(data.length, 1, `Fixture ${table} harus tepat satu baris.`);
  return data[0];
}

async function update(table, id, fields) {
  const { response } = await request(
    `${table}?id=eq.${encodeURIComponent(id)}`,
    { method: "PATCH", body: fields },
  );
  assert.equal(response.ok, true, `Gagal memperbarui fixture ${table}.`);
}

const student = await getOne("students", {
  id: `eq.${studentId}`,
  select: "id,parent_phone",
});
const attendance = await getOne("attendance", {
  id: `eq.${attendanceId}`,
  select: "id,status,student_id",
});
const parentAccessToken = await getOne("parent_access_tokens", {
  id: `eq.${process.env.TEST_AUDIT_PARENT_TOKEN_ID}`,
  select: "id,last_used_at,token_hash",
});
assert.equal(
  attendance.student_id,
  student.id,
  "Fixture absensi harus terkait dengan fixture siswa yang sama.",
);
assert.match(
  student.parent_phone ?? "",
  /^62\d{9,13}$/,
  "Fixture siswa harus memiliki nomor WA valid agar masking dapat diuji.",
);
const settings = await getOne("attendance_settings", {
  id: "eq.true",
  select: "id,clock_in_start",
});

const previousPhone = student.parent_phone;
const changedPhone =
  previousPhone.slice(0, -1) +
  String((Number(previousPhone.slice(-1)) + 1) % 10);
const previousStatus = attendance.status;
const changedStatus = previousStatus === "hadir" ? "terlambat" : "hadir";
const previousClockIn = settings.clock_in_start;
const changedClockIn = previousClockIn === "06:30:00" ? "06:31:00" : "06:30:00";
const previousLastUsedAt = parentAccessToken.last_used_at;
const changedLastUsedAt = new Date().toISOString();

try {
  await update("students", student.id, { parent_phone: changedPhone });
  await update("attendance", attendance.id, { status: changedStatus });
  await update("attendance_settings", "true", {
    clock_in_start: changedClockIn,
  });
  const { response } = await request(
    `parent_access_tokens?id=eq.${encodeURIComponent(parentAccessToken.id)}`,
    {
      method: "PATCH",
      body: { last_used_at: changedLastUsedAt },
      service: true,
    },
  );
  assert.equal(response.ok, true, "Gagal mengubah fixture tautan orang tua.");
} finally {
  const { response: restoreTokenResponse } = await request(
    `parent_access_tokens?id=eq.${encodeURIComponent(parentAccessToken.id)}`,
    {
      method: "PATCH",
      body: { last_used_at: previousLastUsedAt },
      service: true,
    },
  );
  assert.equal(
    restoreTokenResponse.ok,
    true,
    "Gagal memulihkan fixture tautan orang tua.",
  );
  await update("attendance_settings", "true", {
    clock_in_start: previousClockIn,
  });
  await update("attendance", attendance.id, { status: previousStatus });
  await update("students", student.id, { parent_phone: previousPhone });
}

async function auditRows(table, recordId) {
  const { response, data } = await request(
    `audit_logs?${new URLSearchParams({
      select:
        "id,occurred_at,actor_id,actor_role,action,table_name,record_id,old_data,new_data,request_source",
      table_name: `eq.${table}`,
      record_id: `eq.${recordId}`,
      occurred_at: `gte.${startedAt}`,
      order: "occurred_at.asc",
    })}`,
  );
  assert.equal(response.ok, true, "Admin harus dapat membaca audit_logs.");
  assert.ok(Array.isArray(data), "Respons audit_logs harus berupa array.");
  return data;
}

const studentLogs = await auditRows("students", student.id);
const attendanceLogs = await auditRows("attendance", attendance.id);
const settingsLogs = await auditRows("attendance_settings", "true");
const parentTokenLogs = await auditRows(
  "parent_access_tokens",
  parentAccessToken.id,
);

assert.ok(
  studentLogs.some(
    (row) =>
      row.action === "update" &&
      row.new_data?.parent_phone === changedPhone.slice(-4) &&
      row.old_data?.parent_phone === previousPhone.slice(-4),
  ),
  "Perubahan nomor WA harus tercatat dengan empat digit terakhir saja.",
);
assert.ok(
  studentLogs.every(
    (row) =>
      !JSON.stringify(row).includes(previousPhone) &&
      !JSON.stringify(row).includes(changedPhone),
  ),
  "Nomor WA lengkap tidak boleh muncul dalam audit.",
);
assert.ok(
  attendanceLogs.some(
    (row) =>
      row.action === "update" &&
      row.old_data?.status === previousStatus &&
      row.new_data?.status === changedStatus,
  ),
  "Perubahan status absensi harus mencatat status sebelum dan sesudah.",
);
assert.ok(
  settingsLogs.some(
    (row) =>
      row.action === "update" &&
      row.new_data?.clock_in_start === changedClockIn,
  ),
  "Perubahan pengaturan jam harus tercatat.",
);
assert.ok(
  parentTokenLogs.some(
    (row) =>
      row.action === "update" &&
      row.new_data?.last_used_at === changedLastUsedAt,
  ),
  "Perubahan token orang tua harus tercatat.",
);
assert.ok(
  parentTokenLogs.every(
    (row) =>
      !("token_hash" in (row.old_data ?? {})) &&
      !("token_hash" in (row.new_data ?? {})),
  ),
  "token_hash tidak boleh disimpan dalam snapshot audit.",
);

const auditRowId = attendanceLogs[0]?.id;
assert.ok(auditRowId, "Tidak ada baris audit untuk menguji sifat immutable.");
for (const method of ["PATCH", "DELETE"]) {
  const { response } = await request(
    `audit_logs?id=eq.${encodeURIComponent(auditRowId)}`,
    {
      method,
      body: method === "PATCH" ? { request_source: "tampered" } : undefined,
    },
  );
  assert.ok(
    response.status === 401 || response.status === 403,
    `${method} audit_logs harus ditolak (status aktual ${response.status}).`,
  );
}

console.log(
  "PASS audit absensi, pengaturan, portal orang tua, masking, dan immutability.",
);
