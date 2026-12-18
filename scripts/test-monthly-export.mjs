import assert from "node:assert/strict";
import ExcelJS from "exceljs";

const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "TEST_ADMIN_ACCESS_TOKEN",
  "TEST_SESSION_COOKIE",
  "TEST_MONTHLY_CLASS_ID",
  "TEST_REPORT_YEAR",
  "TEST_REPORT_MONTH",
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(
    `Isi environment tes ekspor bulanan berikut: ${missing.join(", ")}`,
  );
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const accessToken = process.env.TEST_ADMIN_ACCESS_TOKEN;
const classId = process.env.TEST_MONTHLY_CLASS_ID;
const year = Number(process.env.TEST_REPORT_YEAR);
const month = Number(process.env.TEST_REPORT_MONTH);
assert.ok(Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12);

const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
const restHeaders = {
  apikey: anonKey,
  Authorization: `Bearer ${accessToken}`,
};

const studentsUrl = new URL(`${supabaseUrl}/rest/v1/students`);
studentsUrl.search = new URLSearchParams({
  select: "id",
  class_id: `eq.${classId}`,
  active: "eq.true",
}).toString();
const studentsResponse = await fetch(studentsUrl, {
  headers: { ...restHeaders, Range: "0-1000" },
});
assert.equal(studentsResponse.ok, true, "Gagal membaca fixture siswa.");
const students = await studentsResponse.json();
assert.equal(students.length, 30, "Fixture kelas uji harus tepat 30 siswa aktif.");

const studentFilter = `in.(${students.map((student) => student.id).join(",")})`;
const attendanceUrl = new URL(`${supabaseUrl}/rest/v1/attendance`);
attendanceUrl.search = new URLSearchParams({
  select: "status",
  student_id: studentFilter,
  and: `(date.gte.${monthStart},date.lte.${monthEnd})`,
}).toString();
const attendanceResponse = await fetch(attendanceUrl, {
  headers: { ...restHeaders, Range: "0-2000" },
});
assert.equal(attendanceResponse.ok, true, "Gagal membaca absensi untuk pembanding.");
const attendanceRows = await attendanceResponse.json();
const manualTotals = {
  hadir: 0,
  terlambat: 0,
  izin: 0,
  sakit: 0,
  alpa: 0,
};
for (const record of attendanceRows) {
  manualTotals[record.status] += 1;
}

const origin = process.env.TEST_APP_ORIGIN || "http://127.0.0.1:3000";
const exportQuery = new URLSearchParams({
  type: "monthly",
  date_from: monthStart,
  date_to: monthEnd,
  class_id: classId,
});
const requestHeaders = { Cookie: process.env.TEST_SESSION_COOKIE };
const excelResponse = await fetch(
  `${origin}/api/reports/export/excel?${exportQuery}`,
  { headers: requestHeaders },
);
assert.equal(
  excelResponse.status,
  200,
  `Ekspor Excel gagal: ${await excelResponse.text()}`,
);
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.load(new Uint8Array(await excelResponse.arrayBuffer()));
const sheet = workbook.getWorksheet("Laporan");
assert.ok(sheet, "Worksheet Laporan tidak ditemukan.");
assert.equal(sheet.getRow(4).cellCount, 39, "Rekap harus memuat tanggal 1-31.");
assert.equal(sheet.rowCount, 35, "Workbook harus memuat 30 siswa dan satu baris total.");
const excelTotals = {
  hadir: sheet.getRow(35).getCell(34).value,
  terlambat: sheet.getRow(35).getCell(35).value,
  izin: sheet.getRow(35).getCell(36).value,
  sakit: sheet.getRow(35).getCell(37).value,
  alpa: sheet.getRow(35).getCell(38).value,
};
assert.deepEqual(excelTotals, manualTotals);

const pdfResponse = await fetch(
  `${origin}/api/reports/export/pdf?${exportQuery}`,
  { headers: requestHeaders },
);
assert.equal(
  pdfResponse.status,
  200,
  `Ekspor PDF gagal: ${await pdfResponse.text()}`,
);
const pdf = Buffer.from(await pdfResponse.arrayBuffer());
assert.equal(pdf.toString("utf8", 0, 5), "%PDF-");

console.log(
  `PASS ekspor Excel/PDF 30 siswa; total SQL REST=${JSON.stringify(manualTotals)}, total XLSX=${JSON.stringify(excelTotals)}.`,
);
