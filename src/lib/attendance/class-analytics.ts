import type { AttendanceStatus } from "@/types/database";

export interface AttendanceAnalyticsStudent {
  id: string;
  full_name: string;
}

export interface AttendanceAnalyticsRecord {
  student_id: string;
  date: string;
  status: AttendanceStatus;
}

export interface DailyAttendancePoint {
  date: string;
  label: string;
  attendanceRate: number | null;
}

export interface MonthlyStudentAttendance {
  studentId: string;
  fullName: string;
  presentDays: number;
  percentage: number;
  consecutiveAbsence: boolean;
}

export interface ClassAttendanceOverview {
  todayCounts: Record<AttendanceStatus, number>;
  unscannedStudents: AttendanceAnalyticsStudent[];
  dailyPoints: DailyAttendancePoint[];
  monthlyStudents: MonthlyStudentAttendance[];
  consecutiveAbsenceIds: string[];
  schoolDayCount: number;
}

export function addCalendarDays(date: string, offset: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + offset));
  return [
    result.getUTCFullYear(),
    String(result.getUTCMonth() + 1).padStart(2, "0"),
    String(result.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function isSchoolDate(
  date: string,
  schoolDays: number[],
  holidays: ReadonlySet<string>,
): boolean {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const isoWeekday = weekday === 0 ? 7 : weekday;

  return (
    weekday !== 0 &&
    weekday !== 6 &&
    schoolDays.includes(isoWeekday) &&
    !holidays.has(date)
  );
}

export function buildClassAttendanceOverview({
  students,
  records,
  today,
  monthStart,
  schoolDays,
  holidayDates,
}: {
  students: AttendanceAnalyticsStudent[];
  records: AttendanceAnalyticsRecord[];
  today: string;
  monthStart: string;
  schoolDays: number[];
  holidayDates: string[];
}): ClassAttendanceOverview {
  const holidaySet = new Set(holidayDates);
  const studentById = new Map(students.map((student) => [student.id, student]));
  const recordByStudentDate = new Map(
    records.map((record) => [`${record.student_id}:${record.date}`, record]),
  );
  const todayCounts: Record<AttendanceStatus, number> = {
    hadir: 0,
    terlambat: 0,
    izin: 0,
    sakit: 0,
    alpa: 0,
  };
  const scannedToday = new Set<string>();

  for (const record of records) {
    if (record.date !== today || !studentById.has(record.student_id)) continue;
    todayCounts[record.status] += 1;
    scannedToday.add(record.student_id);
  }

  const unscannedStudents = students.filter(
    (student) => !scannedToday.has(student.id),
  );
  const monthSchoolDates: string[] = [];
  for (let date = monthStart; date <= today; date = addCalendarDays(date, 1)) {
    if (isSchoolDate(date, schoolDays, holidaySet)) {
      monthSchoolDates.push(date);
    }
  }

  const streakByStudent = new Set<string>();
  for (const student of students) {
    let streak = 0;
    for (
      let date = addCalendarDays(today, -29);
      date <= today;
      date = addCalendarDays(date, 1)
    ) {
      if (!isSchoolDate(date, schoolDays, holidaySet)) continue;
      const record = recordByStudentDate.get(`${student.id}:${date}`);
      streak = record?.status === "alpa" ? streak + 1 : 0;
      if (streak >= 3) streakByStudent.add(student.id);
    }
  }

  const consecutiveAbsenceIds = [...streakByStudent];
  const schoolDayCount = monthSchoolDates.length;
  const monthlyStudents = students
    .map((student) => {
      const presentDays = monthSchoolDates.filter((date) => {
        const status = recordByStudentDate.get(`${student.id}:${date}`)?.status;
        return status === "hadir" || status === "terlambat";
      }).length;
      return {
        studentId: student.id,
        fullName: student.full_name,
        presentDays,
        percentage:
          schoolDayCount === 0
            ? 0
            : Math.round((presentDays / schoolDayCount) * 100),
        consecutiveAbsence: streakByStudent.has(student.id),
      };
    })
    .sort(
      (left, right) =>
        left.percentage - right.percentage ||
        left.fullName.localeCompare(right.fullName),
    );

  const rangeStart = addCalendarDays(today, -29);
  const dailyPoints: DailyAttendancePoint[] = [];
  for (let date = rangeStart; date <= today; date = addCalendarDays(date, 1)) {
    const label = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
    if (
      !isSchoolDate(date, schoolDays, holidaySet) ||
      students.length === 0
    ) {
      dailyPoints.push({ date, label, attendanceRate: null });
      continue;
    }

    const presentCount = records.filter(
      (record) =>
        record.date === date &&
        (record.status === "hadir" || record.status === "terlambat") &&
        studentById.has(record.student_id),
    ).length;
    dailyPoints.push({
      date,
      label,
      attendanceRate: Math.round((presentCount / students.length) * 100),
    });
  }

  return {
    todayCounts,
    unscannedStudents,
    dailyPoints,
    monthlyStudents,
    consecutiveAbsenceIds,
    schoolDayCount,
  };
}
