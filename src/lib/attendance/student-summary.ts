import type { AttendanceStatus } from "@/types/database";

export interface StudentAttendanceSummary {
  counts: Record<AttendanceStatus, number>;
  total: number;
  present: number;
  attendanceRate: number;
}

export function summarizeStudentAttendance(
  statuses: AttendanceStatus[],
): StudentAttendanceSummary {
  const counts: Record<AttendanceStatus, number> = {
    hadir: 0,
    terlambat: 0,
    izin: 0,
    sakit: 0,
    alpa: 0,
  };

  for (const status of statuses) counts[status] += 1;

  const total = statuses.length;
  const present = counts.hadir + counts.terlambat;
  return {
    counts,
    total,
    present,
    attendanceRate: total === 0 ? 0 : Math.round((present / total) * 100),
  };
}
