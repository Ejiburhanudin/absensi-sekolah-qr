import { createHash, randomBytes } from "node:crypto";
import type { AttendanceStatus } from "@/types/database";

export interface ParentAccessTokenState {
  expires_at: string;
  revoked_at: string | null;
}

export function createParentAccessToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashParentAccessToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isParentAccessTokenFormatValid(token: string): boolean {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const decoded = Buffer.from(token, "base64url");
  return decoded.byteLength === 32 && decoded.toString("base64url") === token;
}

export function isParentAccessTokenActive(
  token: ParentAccessTokenState,
  now: Date,
): boolean {
  return token.revoked_at === null && Date.parse(token.expires_at) > now.getTime();
}

export function addUtcMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const targetMonth = month - 1 + months;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return [
    targetYear,
    String(normalizedMonth + 1).padStart(2, "0"),
    String(Math.min(day, lastDay)).padStart(2, "0"),
  ].join("-");
}

export function compareDateStrings(left: string, right: string): number {
  return left.localeCompare(right);
}

export function listSchoolDates(
  startDate: string,
  endDate: string,
  schoolDays: number[],
  holidayDates: Set<string>,
): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);

  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10);
    const isoDay = cursor.getUTCDay() || 7;
    if (schoolDays.includes(isoDay) && !holidayDates.has(date)) {
      dates.push(date);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

export function attendancePercentage(
  schoolDates: string[],
  records: Array<{ date: string; status: AttendanceStatus }>,
): number {
  if (schoolDates.length === 0) return 0;
  const schoolDateSet = new Set(schoolDates);
  const presentDates = new Set(
    records
      .filter(
        (record) =>
          schoolDateSet.has(record.date) &&
          (record.status === "hadir" || record.status === "terlambat"),
      )
      .map((record) => record.date),
  );
  return Math.round((1000 * presentDates.size) / schoolDates.length) / 10;
}

export function getSemesterRange(
  academicYearStart: string,
  academicYearEnd: string,
  today: string,
): { start: string; end: string } {
  const firstSemesterEnd = addUtcMonths(academicYearStart, 6);
  const firstSemesterLastDay = new Date(
    `${firstSemesterEnd}T00:00:00Z`,
  );
  firstSemesterLastDay.setUTCDate(firstSemesterLastDay.getUTCDate() - 1);
  const splitDate = firstSemesterLastDay.toISOString().slice(0, 10);
  const semesterStart = today <= splitDate ? academicYearStart : firstSemesterEnd;
  const semesterEnd =
    today <= splitDate ? splitDate : academicYearEnd;
  return {
    start: semesterStart,
    end: today < semesterEnd ? today : semesterEnd,
  };
}
