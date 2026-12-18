import {
  getJakartaDateString,
  getJakartaDayOfWeek,
  getJakartaTimeString,
} from "./scan.ts";
import { renderNotificationTemplate } from "../wa/templates.ts";

export interface AbsenceSettings {
  clock_in_end: string;
  school_days: number[];
  notify_on_absent: boolean;
  template_absent: string;
}

export interface AbsenceStudent {
  id: string;
  full_name: string;
  wa_opt_in: boolean;
}

export interface AbsenceRepository {
  findSettings(): Promise<AbsenceSettings | null>;
  isHoliday(date: string): Promise<boolean>;
  listActiveStudents(): Promise<AbsenceStudent[]>;
  listAttendanceStudentIds(date: string): Promise<string[]>;
  insertAbsentAttendance(
    students: AbsenceStudent[],
    date: string,
  ): Promise<string[]>;
  enqueueAbsentNotifications(
    notifications: Array<{ studentId: string; message: string }>,
  ): Promise<void>;
}

export interface AbsenceJobResult {
  date: string;
  created: number;
  notificationsQueued: number;
  skippedReason?:
    "before_clock_in_end" | "weekend" | "non_school_day" | "holiday";
}

export async function processAbsentAttendance(
  repository: AbsenceRepository,
  now: Date = new Date(),
): Promise<AbsenceJobResult> {
  const date = getJakartaDateString(now);
  const settings = await repository.findSettings();
  if (!settings) {
    throw new Error("Pengaturan absensi belum dikonfigurasi.");
  }

  const time = getJakartaTimeString(now).slice(0, 5);
  if (time <= settings.clock_in_end.slice(0, 5)) {
    return {
      date,
      created: 0,
      notificationsQueued: 0,
      skippedReason: "before_clock_in_end",
    };
  }

  const day = getJakartaDayOfWeek(now);
  if (day === 6 || day === 7) {
    return {
      date,
      created: 0,
      notificationsQueued: 0,
      skippedReason: "weekend",
    };
  }
  if (!settings.school_days.includes(day)) {
    return {
      date,
      created: 0,
      notificationsQueued: 0,
      skippedReason: "non_school_day",
    };
  }
  if (await repository.isHoliday(date)) {
    return {
      date,
      created: 0,
      notificationsQueued: 0,
      skippedReason: "holiday",
    };
  }

  const [students, recordedStudentIds] = await Promise.all([
    repository.listActiveStudents(),
    repository.listAttendanceStudentIds(date),
  ]);
  const recorded = new Set(recordedStudentIds);
  const missing = students.filter((student) => !recorded.has(student.id));
  if (missing.length === 0) {
    return { date, created: 0, notificationsQueued: 0 };
  }

  const insertedStudentIds = await repository.insertAbsentAttendance(
    missing,
    date,
  );
  const insertedStudents = missing.filter((student) =>
    insertedStudentIds.includes(student.id),
  );
  const notifications = settings.notify_on_absent
    ? insertedStudents
        .filter((student) => student.wa_opt_in)
        .map((student) => ({
          studentId: student.id,
          message: renderNotificationTemplate(settings.template_absent, {
            nama_siswa: student.full_name,
          }),
        }))
    : [];

  if (notifications.length > 0) {
    await repository.enqueueAbsentNotifications(notifications);
  }

  return {
    date,
    created: insertedStudentIds.length,
    notificationsQueued: notifications.length,
  };
}
