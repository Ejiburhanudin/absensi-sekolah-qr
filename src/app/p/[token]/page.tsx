import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { getClientAddress, checkRateLimitByKey } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  attendancePercentage,
  getSemesterRange,
  isParentAccessTokenActive,
  isParentAccessTokenFormatValid,
  hashParentAccessToken,
  listSchoolDates,
} from "@/lib/parent-portal/core";
import type { AttendanceStatus } from "@/types/database";
import { getJakartaDateString } from "@/lib/attendance/scan";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pantau Kehadiran",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
  },
};

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const statusLabels: Record<AttendanceStatus, string> = {
  hadir: "Hadir",
  terlambat: "Terlambat",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
};

const statusColors: Record<AttendanceStatus, string> = {
  hadir: "bg-emerald-100 text-emerald-800",
  terlambat: "bg-amber-100 text-amber-900",
  izin: "bg-sky-100 text-sky-900",
  sakit: "bg-violet-100 text-violet-900",
  alpa: "bg-rose-100 text-rose-900",
};

type AttendanceRow = {
  date: string;
  status: AttendanceStatus;
  check_in_at: string | null;
  check_out_at: string | null;
};

interface ParentPortalPageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ month?: string }>;
}

function monthStart(month: string): string {
  return `${month}-01`;
}

function monthEnd(month: string): string {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value, 0)).toISOString().slice(0, 10);
}

function addMonths(month: string, count: number): string {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + count, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatShortDate(date: string): string {
  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  });
}

function formatTime(dateTime: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateTime));
}

function monthLabel(month: string): string {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1, 1)).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

function getCalendarCells(month: string): Array<number | null> {
  const firstDay = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  const daysInMonth = Number(monthEnd(month).slice(-2));
  const mondayOffset = (firstDay + 6) % 7;
  return [
    ...Array<number | null>(mondayOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
}

function attendanceBadge(status: AttendanceStatus | undefined) {
  if (!status) {
    return (
      <span className="text-xs text-slate-400" aria-label="Belum ada catatan">
        —
      </span>
    );
  }
  return (
    <span
      className={`inline-flex min-h-7 min-w-7 items-center justify-center rounded-full px-2 text-[11px] font-semibold ${statusColors[status]}`}
      title={statusLabels[status]}
      aria-label={statusLabels[status]}
    >
      {status === "hadir"
        ? "H"
        : status === "terlambat"
          ? "T"
          : status === "izin"
            ? "I"
            : status === "sakit"
              ? "S"
              : "A"}
    </span>
  );
}

export default async function ParentPortalPage({
  params,
  searchParams,
}: ParentPortalPageProps) {
  const [{ token }, query, requestHeaders] = await Promise.all([
    params,
    searchParams,
    headers(),
  ]);
  const address = getClientAddress(requestHeaders);
  const rateLimit = checkRateLimitByKey(`parent-portal:${address}`, {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rateLimit.allowed) notFound();

  const parsedToken = tokenSchema.safeParse(token);
  if (!parsedToken.success || !isParentAccessTokenFormatValid(token)) {
    notFound();
  }

  const admin = createAdminClient();
  const { data: tokenRecord, error: tokenError } = await admin
    .from("parent_access_tokens")
    .select("id, student_id, expires_at, revoked_at")
    .eq("token_hash", hashParentAccessToken(token))
    .maybeSingle();
  if (tokenError) throw new Error("Gagal memvalidasi tautan portal orang tua.");
  if (
    !tokenRecord ||
    !isParentAccessTokenActive(tokenRecord, new Date())
  ) {
    notFound();
  }

  const { data: student, error: studentError } = await admin
    .from("students")
    .select("id, nis, full_name, class_id, active")
    .eq("id", tokenRecord.student_id)
    .eq("active", true)
    .maybeSingle();
  if (studentError) throw new Error("Gagal membaca data siswa.");
  if (!student) notFound();

  const { data: classRow, error: classError } = await admin
    .from("classes")
    .select("name, academic_year_id")
    .eq("id", student.class_id)
    .maybeSingle();
  if (classError) throw new Error("Gagal membaca data kelas.");
  if (!classRow) notFound();

  const [
    { data: academicYear, error: yearError },
    { data: settings, error: settingsError },
  ] = await Promise.all([
    admin
      .from("academic_years")
      .select("start_date, end_date")
      .eq("id", classRow.academic_year_id)
      .maybeSingle(),
    admin.from("attendance_settings").select("school_days").eq("id", true).maybeSingle(),
  ]);
  if (yearError) throw new Error("Gagal membaca tahun ajaran.");
  if (settingsError) throw new Error("Gagal membaca pengaturan sekolah.");
  if (!academicYear) notFound();

  const now = new Date();
  const today = getJakartaDateString(now);
  const currentMonth = today.slice(0, 7);
  const firstMonth = academicYear.start_date.slice(0, 7);
  const parsedMonth = monthSchema.safeParse(query.month);
  const requestedMonth = parsedMonth.success ? parsedMonth.data : currentMonth;
  const selectedMonth =
    requestedMonth < firstMonth
      ? firstMonth
      : requestedMonth > currentMonth
        ? currentMonth
        : requestedMonth;
  const range = getSemesterRange(
    academicYear.start_date,
    academicYear.end_date,
    today,
  );
  const historyStart = academicYear.start_date;
  const historyEnd = today;

  const [
    { data: attendance, error: attendanceError },
    { data: holidays, error: holidaysError },
  ] = await Promise.all([
    admin
      .from("attendance")
      .select("date, status, check_in_at, check_out_at")
      .eq("student_id", student.id)
      .gte("date", historyStart)
      .lte("date", historyEnd)
      .order("date", { ascending: false }),
    admin
      .from("holidays")
      .select("date")
      .gte("date", historyStart)
      .lte("date", historyEnd),
  ]);
  if (attendanceError) throw new Error("Gagal membaca riwayat kehadiran.");
  if (holidaysError) throw new Error("Gagal membaca kalender hari libur.");

  const records = (attendance ?? []) as AttendanceRow[];
  const todayRecord = records.find((item) => item.date === today);
  const selectedMonthRecords = records.filter(
    (item) => item.date >= monthStart(selectedMonth) && item.date <= monthEnd(selectedMonth),
  );
  const holidayDates = new Set((holidays ?? []).map((item) => item.date));
  const schoolDays = settings?.school_days ?? [1, 2, 3, 4, 5];
  const monthSchoolDates = listSchoolDates(
    monthStart(currentMonth),
    today,
    schoolDays,
    holidayDates,
  );
  const semesterSchoolDates = listSchoolDates(
    range.start,
    range.end,
    schoolDays,
    holidayDates,
  );
  const monthPercentage = attendancePercentage(monthSchoolDates, records);
  const semesterPercentage = attendancePercentage(semesterSchoolDates, records);
  const recordsByDate = new Map(
    selectedMonthRecords.map((record) => [record.date, record.status]),
  );
  const calendarCells = getCalendarCells(selectedMonth);
  const canGoBack = selectedMonth > firstMonth;
  const canGoForward = selectedMonth < currentMonth;
  const events = records
    .flatMap((record) => [
      ...(record.check_in_at
        ? [{ at: record.check_in_at, date: record.date, label: "Masuk" as const }]
        : []),
      ...(record.check_out_at
        ? [{ at: record.check_out_at, date: record.date, label: "Pulang" as const }]
        : []),
    ])
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
    .slice(0, 10);

  const { data: usedToken, error: lastUsedError } = await admin
    .from("parent_access_tokens")
    .update({ last_used_at: now.toISOString() })
    .eq("id", tokenRecord.id)
    .is("revoked_at", null)
    .gt("expires_at", now.toISOString())
    .select("id")
    .maybeSingle();
  if (lastUsedError) throw new Error("Gagal mencatat penggunaan tautan.");
  if (!usedToken) notFound();

  const statusText = todayRecord
    ? statusLabels[todayRecord.status]
    : "Belum ada catatan";

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-10">
      <header className="rounded-3xl bg-blue-700 p-5 text-white sm:p-7">
        <p className="text-xs font-semibold tracking-widest text-blue-100">
          PANTAU KEHADIRAN
        </p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{student.full_name}</h1>
        <p className="mt-1 text-sm text-blue-100">
          Kelas {classRow.name} · NIS berakhir {student.nis.slice(-3)}
        </p>
        <div className="mt-5 rounded-2xl bg-white/10 p-4">
          <p className="text-xs text-blue-100">Status hari ini</p>
          <p className="mt-1 text-xl font-bold">{statusText}</p>
          {todayRecord?.check_in_at && (
            <p className="mt-1 text-sm text-blue-100">
              Masuk pukul {formatTime(todayRecord.check_in_at)}
            </p>
          )}
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <MetricCard label="Kehadiran bulan ini" value={`${monthPercentage}%`} />
        <MetricCard
          label={`Kehadiran ${range.start === academicYear.start_date ? "Semester 1" : "Semester 2"}`}
          value={`${semesterPercentage}%`}
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Kalender kehadiran</h2>
          <p className="text-right text-xs text-slate-500">
            Bulatan berwarna menunjukkan status
          </p>
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          {canGoBack ? (
            <Link
              aria-label="Bulan sebelumnya"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
              href={`/p/${token}?month=${addMonths(selectedMonth, -1)}`}
            >
              Sebelumnya
            </Link>
          ) : (
            <span />
          )}
          <h3 className="text-sm font-semibold capitalize text-slate-900">
            {monthLabel(selectedMonth)}
          </h3>
          {canGoForward ? (
            <Link
              aria-label="Bulan berikutnya"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
              href={`/p/${token}?month=${addMonths(selectedMonth, 1)}`}
            >
              Berikutnya
            </Link>
          ) : (
            <span />
          )}
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1 text-center">
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => (
            <p className="py-2 text-[11px] font-semibold text-slate-500" key={day}>
              {day}
            </p>
          ))}
          {calendarCells.map((day, index) => {
            if (day === null) {
              return <span aria-hidden="true" className="min-h-11" key={`empty-${index}`} />;
            }
            const date = `${selectedMonth}-${String(day).padStart(2, "0")}`;
            const status = recordsByDate.get(date);
            return (
              <div
                className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg"
                key={date}
                title={status ? `${day}: ${statusLabels[status]}` : String(day)}
              >
                {attendanceBadge(status)}
                <span className="text-[10px] tabular-nums text-slate-600">{day}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-3 gap-y-2 border-t border-slate-100 pt-3">
          {(Object.keys(statusLabels) as AttendanceStatus[]).map((status) => (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600" key={status}>
              {attendanceBadge(status)}
              {statusLabels[status]}
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-base font-bold text-slate-900">10 aktivitas terakhir</h2>
        {events.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Belum ada jam masuk atau pulang.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {events.map((event) => (
              <li className="flex items-center justify-between gap-3 py-3" key={`${event.at}-${event.label}`}>
                <div>
                  <p className="text-sm font-semibold text-slate-800">{event.label}</p>
                  <p className="text-xs text-slate-500">{formatShortDate(event.date)}</p>
                </div>
                <time className="text-sm font-semibold tabular-nums text-slate-900">
                  {formatTime(event.at)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="text-center text-xs text-slate-500">
        Informasi ini hanya menampilkan kehadiran siswa yang terhubung ke tautan ini.
      </footer>
    </main>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs leading-5 text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}
