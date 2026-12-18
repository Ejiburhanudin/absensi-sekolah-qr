import crypto from "node:crypto";
import { renderNotificationTemplate } from "../wa/templates.ts";
import { checkRateLimitByKey } from "../security/rate-limit.ts";

/**
 * Modul logika bisnis pemindaian QR untuk pencatatan absensi.
 * HANYA berjalan di server. Waktu selalu di Asia/Jakarta.
 */

// ─── Types ───────────────────────────────────────────────────────
export type ScanAction =
  | "check_in_hadir"
  | "check_in_terlambat"
  | "check_out"
  | "duplicate"
  | "outside_hours"
  | "holiday"
  | "not_school_day";

export interface ScanDetermination {
  action: ScanAction;
  message: string;
}

export interface TimeSettings {
  clock_in_start: string; // "HH:MM" format
  late_after: string;
  clock_in_end: string;
  clock_out_start: string;
  school_days: number[]; // ISO days: 1=Mon..7=Sun
}

export interface ExistingAttendance {
  check_in_at: string | null;
  check_out_at: string | null;
}

export interface ScanStudent {
  id: string;
  full_name: string;
  parent_name: string | null;
  class_id: string;
  wa_opt_in: boolean;
  qr_version: number;
  active: boolean;
}

export interface ScanSettings extends TimeSettings {
  notify_on_check_in: boolean;
  notify_on_check_out: boolean;
  template_check_in: string;
  template_late: string;
  template_check_out: string;
}

export interface ScanLogInput {
  student_id: string | null;
  raw_payload_hash: string;
  result:
    | "ok"
    | "duplicate"
    | "invalid_signature"
    | "unknown_student"
    | "outside_hours";
  scanned_at: string;
  device_label: string;
}

export interface OfflineScanLogInput extends ScanLogInput {
  is_offline: true;
  client_timestamp: string;
  idempotency_key: string;
  is_suspicious: boolean;
}

export interface ScanRepository {
  findStudent(studentId: string): Promise<ScanStudent | null>;
  findSettings(): Promise<ScanSettings | null>;
  isHoliday(date: string): Promise<boolean>;
  findAttendance(
    studentId: string,
    date: string,
  ): Promise<(ExistingAttendance & { id: string }) | null>;
  findClassName(classId: string): Promise<string | null>;
  findOfflineScanByIdempotencyKey?(idempotencyKey: string): Promise<{
    result: ScanLogInput["result"];
    student_id: string | null;
    is_suspicious: boolean;
  } | null>;
  insertCheckIn(input: {
    studentId: string;
    date: string;
    timestamp: string;
    status: "hadir" | "terlambat";
  }): Promise<void>;
  updateCheckOut(attendanceId: string, timestamp: string): Promise<void>;
  insertCheckOut(input: {
    studentId: string;
    date: string;
    timestamp: string;
  }): Promise<void>;
  writeScanLog(input: ScanLogInput): Promise<void>;
  writeOfflineScanLog?(input: OfflineScanLogInput): Promise<void>;
  enqueueNotification(input: {
    studentId: string;
    type: "check_in" | "check_out";
    message: string;
  }): Promise<void>;
}

export interface ScanVerification {
  valid: boolean;
  studentId?: string;
  error?: string;
}

export interface ScanProcessInput {
  payload: string;
  deviceLabel: string;
  isOffline?: boolean;
  clientTimestamp?: string;
  idempotencyKey?: string;
}

export interface ScanProcessResult {
  success: boolean;
  result:
    | "ok"
    | "duplicate"
    | "invalid_signature"
    | "unknown_student"
    | "outside_hours"
    | "holiday"
    | "not_school_day";
  message: string;
  data?: {
    student_name?: string;
    class_name?: string;
    time?: string;
    status?: string;
  };
}

export interface ScanProcessDependencies {
  repository: ScanRepository;
  verifyPayload: (
    payload: string,
    currentStudentVersion?: number,
  ) => ScanVerification;
  now?: Date;
}

// ─── Helper: Get current Jakarta time ────────────────────────────
export function getJakartaNow(): Date {
  // Buat Date baru lalu konversi ke Asia/Jakarta
  const now = new Date();
  // Gunakan Intl untuk mendapat string Jakarta, lalu parse kembali
  const jakartaStr = now.toLocaleString("en-US", {
    timeZone: "Asia/Jakarta",
  });
  return new Date(jakartaStr);
}

export function getJakartaDateString(date?: Date): string {
  const d = date ?? new Date();
  const jakartaStr = d.toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  }); // "YYYY-MM-DD"
  return jakartaStr;
}

export function getJakartaTimeString(date?: Date): string {
  const d = date ?? new Date();
  const jakartaStr = d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }); // "HH:MM:SS"
  return jakartaStr;
}

export function getJakartaDayOfWeek(date?: Date): number {
  const d = date ?? new Date();
  // JavaScript getDay(): 0=Sun..6=Sat → convert to ISO: 1=Mon..7=Sun
  const jakartaStr = d.toLocaleDateString("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
  });

  // Parse weekday from formatted string
  const dayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return dayMap[jakartaStr] ?? 0;
}

export function getJakartaTimestamp(date: Date = new Date()): string {
  // ISO string with Jakarta offset (+07:00)
  const jakartaStr = date.toLocaleString("sv-SE", {
    timeZone: "Asia/Jakarta",
  }); // "YYYY-MM-DD HH:MM:SS"
  return jakartaStr.replace(" ", "T") + "+07:00";
}

// ─── Helper: Compare time strings ────────────────────────────────
function timeToMinutes(timeStr: string): number {
  const parts = timeStr.split(":");
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  return hours * 60 + minutes;
}

// ─── Core: Determine scan action ─────────────────────────────────
export function determineScanAction(
  settings: TimeSettings,
  currentTime: string, // "HH:MM:SS" format
  currentDayISO: number, // 1=Mon..7=Sun
  isHoliday: boolean,
  existingAttendance: ExistingAttendance | null,
): ScanDetermination {
  // 1. Cek hari libur
  if (isHoliday) {
    return {
      action: "holiday",
      message: "Hari ini adalah hari libur. Absensi tidak aktif.",
    };
  }

  // 2. Cek hari sekolah
  if (!settings.school_days.includes(currentDayISO)) {
    return {
      action: "not_school_day",
      message: "Hari ini bukan hari sekolah. Absensi tidak aktif.",
    };
  }

  const nowMinutes = timeToMinutes(currentTime);
  const clockInStart = timeToMinutes(settings.clock_in_start);
  const lateAfter = timeToMinutes(settings.late_after);
  const clockInEnd = timeToMinutes(settings.clock_in_end);
  const clockOutStart = timeToMinutes(settings.clock_out_start);

  // 3. Cek di luar jam operasional
  if (nowMinutes < clockInStart) {
    return {
      action: "outside_hours",
      message: `Pemindaian terlalu awal. Jam masuk mulai pukul ${settings.clock_in_start}.`,
    };
  }

  // 4. Jendela check-out (setelah clock_out_start)
  if (nowMinutes >= clockOutStart) {
    if (existingAttendance?.check_out_at) {
      return {
        action: "duplicate",
        message: "Siswa sudah tercatat pulang hari ini.",
      };
    }
    return {
      action: "check_out",
      message: "Pemindaian pulang berhasil.",
    };
  }

  // 5. Jendela check-in (clockInStart <= now < clockOutStart)
  if (nowMinutes <= clockInEnd) {
    // Masih dalam jendela check-in
    if (existingAttendance?.check_in_at) {
      return {
        action: "duplicate",
        message: "Siswa sudah tercatat hadir hari ini.",
      };
    }

    if (nowMinutes <= lateAfter) {
      return {
        action: "check_in_hadir",
        message: "Siswa hadir tepat waktu.",
      };
    } else {
      return {
        action: "check_in_terlambat",
        message: "Siswa hadir terlambat.",
      };
    }
  }

  // 6. Antara clockInEnd dan clockOutStart: belum jam pulang
  if (existingAttendance?.check_in_at) {
    return {
      action: "duplicate",
      message: "Siswa sudah tercatat hadir. Jam pulang belum dimulai.",
    };
  }

  // Belum check-in dan sudah lewat jam masuk
  return {
    action: "outside_hours",
    message: `Jam absensi masuk sudah ditutup (batas: ${settings.clock_in_end}). Gunakan absensi manual.`,
  };
}

export async function processScan(
  input: ScanProcessInput,
  dependencies: ScanProcessDependencies,
): Promise<ScanProcessResult> {
  const { repository, verifyPayload } = dependencies;
  const receivedAt = dependencies.now ?? new Date();
  const offlineLogWriter = repository.writeOfflineScanLog;
  const now = input.clientTimestamp
    ? new Date(input.clientTimestamp)
    : receivedAt;
  if (
    Number.isNaN(now.getTime()) ||
    (input.isOffline &&
      (!input.clientTimestamp || !input.idempotencyKey || !offlineLogWriter))
  ) {
    throw new Error("Metadata scan offline tidak lengkap atau tidak valid.");
  }

  const payloadHash = hashPayload(input.payload);
  const timestamp = getJakartaTimestamp(now);
  const loggedAt = getJakartaTimestamp(receivedAt);
  const date = getJakartaDateString(now);
  const time = getJakartaTimeString(now);

  const writeLog = async (
    studentId: string | null,
    result: ScanLogInput["result"],
  ) => {
    const scanLog: ScanLogInput = {
      student_id: studentId,
      raw_payload_hash: payloadHash,
      result,
      scanned_at: input.isOffline ? loggedAt : timestamp,
      device_label: input.deviceLabel,
    };

    if (input.isOffline) {
      const clientTimestamp = input.clientTimestamp;
      const idempotencyKey = input.idempotencyKey;
      if (!clientTimestamp || !idempotencyKey || !offlineLogWriter) {
        throw new Error(
          "Metadata scan offline tidak lengkap atau tidak valid.",
        );
      }

      await offlineLogWriter({
        ...scanLog,
        is_offline: true,
        client_timestamp: new Date(clientTimestamp).toISOString(),
        idempotency_key: idempotencyKey,
        is_suspicious: false,
      });
      return;
    }

    await repository.writeScanLog(scanLog);
  };

  const initialVerification = verifyPayload(input.payload);
  if (!initialVerification.valid || !initialVerification.studentId) {
    await writeLog(null, "invalid_signature");
    return {
      success: false,
      result: "invalid_signature",
      message:
        initialVerification.error ||
        "Kode QR tidak valid atau telah dipalsukan.",
    };
  }

  const student = await repository.findStudent(initialVerification.studentId);
  if (!student || !student.active) {
    await writeLog(student?.id ?? null, "unknown_student");
    return {
      success: false,
      result: "unknown_student",
      message: student
        ? "Siswa sudah tidak aktif."
        : "Siswa tidak ditemukan dalam sistem.",
    };
  }

  const currentVerification = verifyPayload(input.payload, student.qr_version);
  if (!currentVerification.valid) {
    await writeLog(student.id, "invalid_signature");
    return {
      success: false,
      result: "invalid_signature",
      message: currentVerification.error || "Kartu QR sudah kedaluwarsa.",
    };
  }

  const settings = await repository.findSettings();
  if (!settings) {
    await writeLog(student.id, "outside_hours");
    return {
      success: false,
      result: "outside_hours",
      message: "Pengaturan absensi belum dikonfigurasi. Hubungi admin.",
    };
  }

  const isHoliday = await repository.isHoliday(date);
  const existingAttendance = await repository.findAttendance(student.id, date);
  const determination = determineScanAction(
    settings,
    time,
    getJakartaDayOfWeek(now),
    isHoliday,
    existingAttendance,
  );

  let logResult: ScanLogInput["result"];
  switch (determination.action) {
    case "check_in_hadir":
    case "check_in_terlambat":
    case "check_out":
      logResult = "ok";
      break;
    case "duplicate":
      logResult = "duplicate";
      break;
    default:
      logResult = "outside_hours";
  }

  if (determination.action === "check_in_hadir") {
    await repository.insertCheckIn({
      studentId: student.id,
      date,
      timestamp,
      status: "hadir",
    });
  } else if (determination.action === "check_in_terlambat") {
    await repository.insertCheckIn({
      studentId: student.id,
      date,
      timestamp,
      status: "terlambat",
    });
  } else if (determination.action === "check_out") {
    if (existingAttendance) {
      await repository.updateCheckOut(existingAttendance.id, timestamp);
    } else {
      await repository.insertCheckOut({
        studentId: student.id,
        date,
        timestamp,
      });
    }
  }

  await writeLog(student.id, logResult);
  const className = await repository.findClassName(student.class_id);

  if (student.wa_opt_in) {
    let notificationType: "check_in" | "check_out" | null = null;
    if (
      (determination.action === "check_in_hadir" ||
        determination.action === "check_in_terlambat") &&
      settings.notify_on_check_in
    ) {
      notificationType = "check_in";
    } else if (
      determination.action === "check_out" &&
      settings.notify_on_check_out
    ) {
      notificationType = "check_out";
    }

    if (notificationType) {
      const status =
        determination.action === "check_in_terlambat"
          ? "terlambat"
          : determination.action === "check_out"
            ? "pulang"
            : "hadir";
      const template =
        notificationType === "check_out"
          ? settings.template_check_out
          : status === "terlambat"
            ? settings.template_late
            : settings.template_check_in;
      await repository.enqueueNotification({
        studentId: student.id,
        type: notificationType,
        message: renderNotificationTemplate(template, {
          nama_ortu: student.parent_name || "Orang tua/wali",
          nama_siswa: student.full_name,
          kelas: className || "-",
          jam: `${time.substring(0, 5)} WIB`,
        }),
      });
    }
  }

  const data = {
    student_name: student.full_name,
    class_name: className || "-",
    time: time.substring(0, 5),
  };

  if (logResult === "ok") {
    const status =
      determination.action === "check_in_hadir"
        ? "Hadir"
        : determination.action === "check_in_terlambat"
          ? "Terlambat"
          : "Pulang";
    return {
      success: true,
      result: "ok",
      message: determination.message,
      data: { ...data, status },
    };
  }

  const result =
    determination.action === "duplicate"
      ? "duplicate"
      : determination.action === "holiday"
        ? "holiday"
        : determination.action === "not_school_day"
          ? "not_school_day"
          : "outside_hours";

  return {
    success: false,
    result,
    message: determination.message,
    data,
  };
}

// ─── Helper: Hash payload for scan_logs ──────────────────────────
export function hashPayload(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function isSuspiciousOfflineTimestamp(
  clientTimestamp: Date,
  synchronizedAt: Date,
): boolean {
  const clientTime = clientTimestamp.getTime();
  const serverTime = synchronizedAt.getTime();
  return (
    !Number.isFinite(clientTime) ||
    !Number.isFinite(serverTime) ||
    clientTime > serverTime ||
    serverTime - clientTime > 24 * 60 * 60 * 1000
  );
}

// ─── Rate limiter sederhana per device_label ─────────────────────
const RATE_LIMIT_WINDOW_MS = 5000; // 5 detik
const RATE_LIMIT_MAX_SCANS = 3; // max 3 scan per 5 detik per device

export function checkRateLimit(deviceLabel: string): {
  allowed: boolean;
  message?: string;
} {
  const result = checkRateLimitByKey(
    `scan-device:${deviceLabel || "__unknown__"}`,
    {
      limit: RATE_LIMIT_MAX_SCANS,
      windowMs: RATE_LIMIT_WINDOW_MS,
    },
  );
  if (!result.allowed) {
    return {
      allowed: false,
      message: `Terlalu banyak scan dari perangkat "${deviceLabel}". Coba lagi dalam beberapa detik.`,
    };
  }

  return { allowed: true };
}
