import { z } from "zod";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, QrCode } from "lucide-react";
import { AdminDashboard } from "./admin-dashboard";
import { getJakartaDateString } from "@/lib/attendance/scan";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { redirect } from "next/navigation";
import { StudentCorrectionRequests } from "@/components/student-correction-requests";
import { StudentTodaySchedule } from "@/components/student-today-schedule";
import { summarizeStudentAttendance } from "@/lib/attendance/student-summary";
import { getJakartaScheduleDay } from "@/lib/schedules/jakarta-day";

export const metadata = {
  title: "Dashboard | Absensi Sekolah QR",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ class_id?: string; date?: string }>;
}) {
  const { user, profile, authUnavailable } = await getCurrentUserWithProfile();
  if (authUnavailable) redirect("/auth-unavailable");
  if (profile?.role === "admin") {
    return <AdminDashboard />;
  }
  if (profile?.role === "guru") {
    if (!user) return null;
    return (
      <TeacherDashboard
        searchParams={searchParams}
        userId={user.id}
        fullName={profile.full_name}
      />
    );
  }
  if (profile?.role === "wali_kelas" && user) {
    return <HomeroomDashboard userId={user.id} fullName={profile.full_name} />;
  }
  if (profile?.role === "siswa") {
    return <StudentDashboard />;
  }

  const roleLabels = {
    admin: "Administrator",
    wali_kelas: "Wali Kelas",
    guru: "Guru Pengajar",
    siswa: "Siswa",
  };

  const roleLabel = profile?.role ? roleLabels[profile.role] : "Pengguna";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Selamat Datang, {profile?.full_name || "Pengguna"}!
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Anda masuk sebagai{" "}
          <span className="font-semibold text-foreground">{roleLabel}</span> pada sistem Absensi Sekolah QR.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <p className="text-sm font-medium text-muted-foreground">Status Akun</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-base font-semibold text-foreground">Aktif</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <p className="text-sm font-medium text-muted-foreground">Peran Pengguna</p>
          <p className="mt-2 text-base font-semibold text-foreground">
            {roleLabel}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <p className="text-sm font-medium text-muted-foreground">Zona Waktu</p>
          <p className="mt-2 text-base font-semibold text-foreground">
            WIB (Asia/Jakarta)
          </p>
        </div>
      </div>
    </div>
  );
}

async function StudentDashboard() {
  const supabase = await createClient();
  const { data: studentProfiles, error: profileError } = await supabase.rpc(
    "get_student_portal_profile",
  );
  if (profileError) {
    throw new Error(`Gagal memuat profil siswa: ${profileError.message}`);
  }

  const student = studentProfiles?.[0];
  if (!student) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
        <h1 className="text-xl font-bold">Akun belum terhubung</h1>
        <p className="mt-2 text-sm leading-6">
          Data akun ini belum terhubung ke siswa aktif. Hubungi administrator
          sekolah untuk mendapatkan bantuan.
        </p>
      </section>
    );
  }

  const { data: records, error: attendanceError } = await supabase
    .from("attendance")
    .select("id, date, status, check_in_at, check_out_at")
    .eq("student_id", student.student_id)
    .order("date", { ascending: false })
    .limit(30);
  if (attendanceError) {
    throw new Error(`Gagal memuat riwayat absensi: ${attendanceError.message}`);
  }

  const { data: classSchedules, error: scheduleError } = await supabase
    .from("class_schedules")
    .select(
      "id, day_of_week, lesson_number, start_time, end_time, subject_name, teacher_name, room",
    )
    .eq("class_id", student.class_id)
    .order("day_of_week", { ascending: true })
    .order("lesson_number", { ascending: true });
  if (scheduleError) {
    throw new Error(`Gagal memuat jadwal pelajaran: ${scheduleError.message}`);
  }
  const today = getJakartaScheduleDay();

  const { data: attendanceStatuses, error: summaryError } = await supabase
    .from("attendance")
    .select("status")
    .eq("student_id", student.student_id);
  if (summaryError) {
    throw new Error(`Gagal menghitung rekap absensi: ${summaryError.message}`);
  }
  const summary = summarizeStudentAttendance(
    (attendanceStatuses ?? []).map((record) => record.status),
  );

  const { data: correctionRequests, error: correctionError } = await supabase
    .from("attendance_correction_requests")
    .select(
      "id, attendance_id, attendance_date, original_status, requested_status, reason, status, admin_response",
    )
    .order("created_at", { ascending: false })
    .limit(20);
  if (correctionError) {
    throw new Error(`Gagal memuat permintaan koreksi: ${correctionError.message}`);
  }

  const statusLabels = {
    hadir: "Hadir",
    terlambat: "Terlambat",
    izin: "Izin",
    sakit: "Sakit",
    alpa: "Alpa",
  };
  const statusStyles = {
    hadir: "bg-emerald-100 text-emerald-800",
    terlambat: "bg-amber-100 text-amber-800",
    izin: "bg-sky-100 text-sky-800",
    sakit: "bg-violet-100 text-violet-800",
    alpa: "bg-red-100 text-red-800",
  };
  const formatTime = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(value))
      : "-";

  return (
    <div className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-r from-[#123caa] via-[#1658d5] to-[#2783ed] px-5 py-7 text-white shadow-xl shadow-blue-900/10 sm:px-8 sm:py-8">
        <p className="text-xs font-bold tracking-[0.18em] text-blue-100 uppercase">
          Portal siswa
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          Selamat datang, {student.full_name}
        </h1>
        <p className="mt-2 text-sm text-blue-100">
          NIS {student.nis} · Kelas {student.class_name}
        </p>
      </section>

      <StudentTodaySchedule
        className={student.class_name}
        schedules={classSchedules ?? []}
        initialDay={today}
      />

      <StudentCorrectionRequests
        attendance={(records ?? []).map(({ id, date, status }) => ({
          id,
          date,
          status,
        }))}
        requests={correctionRequests ?? []}
      />

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-semibold text-foreground">Rekap kehadiran</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ringkasan seluruh catatan absensi yang tersedia.
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            {summary.present} hadir dari {summary.total} catatan
          </p>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width]"
            style={{ width: `${summary.attendanceRate}%` }}
          />
        </div>
        <p className="mt-2 text-sm font-semibold text-foreground">
          Tingkat kehadiran tercatat: {summary.attendanceRate}%
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ["hadir", "Hadir", "text-emerald-700"],
              ["terlambat", "Terlambat", "text-amber-700"],
              ["izin", "Izin", "text-sky-700"],
              ["sakit", "Sakit", "text-violet-700"],
              ["alpa", "Alpa", "text-red-700"],
            ] as const
          ).map(([status, label, colorClass]) => (
            <div key={status} className="rounded-xl bg-muted/50 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className={`mt-1 text-xl font-bold ${colorClass}`}>
                {summary.counts[status]}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold text-foreground">Riwayat absensi</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Menampilkan hingga 30 catatan terbaru.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Masuk</th>
                <th className="px-5 py-3">Pulang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(records ?? []).map((record) => (
                <tr key={record.date}>
                  <td className="whitespace-nowrap px-5 py-3">
                    {new Date(`${record.date}T12:00:00+07:00`).toLocaleDateString(
                      "id-ID",
                      { timeZone: "Asia/Jakarta", dateStyle: "medium" },
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[record.status]}`}
                    >
                      {statusLabels[record.status]}
                    </span>
                  </td>
                  <td className="px-5 py-3">{formatTime(record.check_in_at)}</td>
                  <td className="px-5 py-3">{formatTime(record.check_out_at)}</td>
                </tr>
              ))}
              {(!records || records.length === 0) && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-8 text-center text-muted-foreground"
                  >
                    Belum ada catatan absensi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

async function HomeroomDashboard({
  userId,
  fullName,
}: {
  userId: string;
  fullName: string;
}) {
  const supabase = await createClient();
  const { data: classes, error: classesError } = await supabase
    .from("classes")
    .select("id, name")
    .eq("homeroom_teacher_id", userId)
    .order("name");
  if (classesError) {
    throw new Error(`Gagal membaca kelas binaan: ${classesError.message}`);
  }

  const assignedClasses = classes ?? [];
  if (assignedClasses.length === 0) {
    return (
      <div className="space-y-5">
        <section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-r from-[#123caa] via-[#1658d5] to-[#2783ed] px-5 py-7 text-white shadow-xl shadow-blue-900/10 sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -top-20 right-[-3rem] -z-10 h-64 w-64 rounded-full border-[32px] border-white/10" />
          <p className="text-xs font-bold tracking-[0.18em] text-blue-100 uppercase">
            Dashboard wali kelas
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Selamat datang, {fullName}
          </h1>
          <p className="mt-2 text-sm text-blue-100">
            Kelola kehadiran kelas binaan dalam satu tempat.
          </p>
        </section>
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center shadow-sm">
          <h2 className="font-semibold text-foreground">
            Belum ada kelas binaan
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Minta administrator membuka menu Kelas, mengubah kelas yang
            ditugaskan kepada Anda, lalu memilih nama Anda pada bagian Wali
            Kelas. Kelas yang dibuat melalui impor CSV tidak otomatis
            ditugaskan.
          </p>
          <Link
            className="mt-4 inline-flex h-10 items-center rounded-xl bg-foreground px-4 text-sm font-semibold text-background"
            href="/kelas-saya"
          >
            Buka Kelas Saya
          </Link>
        </div>
      </div>
    );
  }

  const classIds = assignedClasses.map((classItem) => classItem.id);
  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id")
    .in("class_id", classIds)
    .eq("active", true);
  if (studentsError) {
    throw new Error(`Gagal membaca siswa kelas binaan: ${studentsError.message}`);
  }

  const studentIds = (students ?? []).map((student) => student.id);
  const today = getJakartaDateString(new Date());
  const { data: attendance, error: attendanceError } =
    studentIds.length > 0
      ? await supabase
          .from("attendance")
          .select("status")
          .eq("date", today)
          .in("student_id", studentIds)
      : { data: [], error: null };
  if (attendanceError) {
    throw new Error(`Gagal membaca absensi hari ini: ${attendanceError.message}`);
  }

  const counts = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 };
  for (const record of attendance ?? []) counts[record.status] += 1;

  return (
    <div className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-r from-[#123caa] via-[#1658d5] to-[#2783ed] px-5 py-7 text-white shadow-xl shadow-blue-900/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -top-20 right-[-3rem] -z-10 h-64 w-64 rounded-full border-[32px] border-white/10" />
        <div className="pointer-events-none absolute right-28 bottom-[-8rem] -z-10 h-64 w-64 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-blue-100 uppercase">
              Dashboard wali kelas
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Selamat datang, {fullName}
            </h1>
            <p className="mt-2 text-sm text-blue-100">
              Ringkasan kelas binaan ·{" "}
              {new Date(`${today}T12:00:00+07:00`).toLocaleDateString(
                "id-ID",
                { timeZone: "Asia/Jakarta", dateStyle: "long" },
              )}
            </p>
          </div>
          <Link
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-blue-800 shadow-sm transition hover:bg-blue-50"
            href="/absensi-manual"
          >
            <ClipboardCheck className="h-4 w-4" />
            Catat absensi
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryCard label="Kelas binaan" value={assignedClasses.length} />
        <SummaryCard label="Siswa aktif" value={students?.length ?? 0} />
        {Object.entries(statusNames).map(([status, label]) => (
          <SummaryCard
            key={status}
            label={`Status ${label.toLowerCase()} hari ini`}
            value={counts[status as keyof typeof counts]}
          />
        ))}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-[0_4px_18px_rgba(27,54,93,0.04)]">
        <h2 className="font-semibold text-foreground">Kelas yang ditugaskan</h2>
        <ul className="mt-3 divide-y divide-border">
          {assignedClasses.map((classItem) => (
            <li
              className="flex items-center justify-between gap-3 py-3 text-sm"
              key={classItem.id}
            >
              <span className="font-semibold text-foreground">
                Kelas {classItem.name}
              </span>
              <Link
                className="text-blue-700 underline underline-offset-2"
                href={`/kelas-saya?class_id=${classItem.id}`}
              >
                Lihat ringkasan
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <nav aria-label="Aksi wali kelas" className="flex flex-wrap gap-2">
        {[
          { title: "Kelas Saya", href: "/kelas-saya", icon: ClipboardCheck },
          { title: "Absensi Manual", href: "/absensi-manual", icon: ClipboardCheck },
          { title: "Laporan", href: "/laporan", icon: ClipboardCheck },
          { title: "Scanner", href: "/scanner", icon: QrCode },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition hover:border-blue-200 hover:bg-blue-50"
              href={item.href}
              key={item.href}
            >
              <Icon className="h-4 w-4 text-blue-700" />
              {item.title}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5 shadow-xs">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
        {value}
      </p>
    </article>
  );
}

const dateSchema = z.iso.date();
const statusNames = {
  hadir: "Hadir",
  terlambat: "Terlambat",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
} as const;

const statusColors = {
  hadir: "bg-emerald-50 text-emerald-800",
  terlambat: "bg-amber-50 text-amber-800",
  izin: "bg-blue-50 text-blue-800",
  sakit: "bg-violet-50 text-violet-800",
  alpa: "bg-rose-50 text-rose-800",
} as const;

async function TeacherDashboard({
  searchParams,
  userId,
  fullName,
}: {
  searchParams: Promise<{ class_id?: string; date?: string }>;
  userId: string;
  fullName: string;
}) {
  const [params, supabase] = await Promise.all([
    searchParams,
    createClient(),
  ]);
  const { data: classes, error: classesError } = await supabase
    .from("classes")
    .select("id, name")
    .eq("homeroom_teacher_id", userId)
    .order("name");
  if (classesError) {
    throw new Error(`Gagal membaca daftar kelas: ${classesError.message}`);
  }

  const availableClasses = classes ?? [];
  const today = getJakartaDateString(new Date());
  const parsedDate = dateSchema.safeParse(params.date);
  const selectedDate = parsedDate.success ? parsedDate.data : today;
  const selectedClass =
    availableClasses.find((item) => item.id === params.class_id) ??
    availableClasses[0];

  if (!selectedClass) {
    return (
      <main className="mx-auto max-w-6xl space-y-5">
        <TeacherPageHeading />
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Belum ada kelas yang ditugaskan kepada Anda. Minta administrator
          menetapkan akun Anda pada menu Kelas.
        </div>
      </main>
    );
  }

  const classIds = availableClasses.map((classItem) => classItem.id);
  const { data: assignedStudents, error: assignedStudentsError } = await supabase
    .from("students")
    .select("id, nis, full_name, class_id")
    .in("class_id", classIds)
    .eq("active", true)
    .order("full_name");
  if (assignedStudentsError) {
    throw new Error(
      `Gagal membaca siswa kelas yang ditugaskan: ${assignedStudentsError.message}`,
    );
  }

  const allAssignedStudents = assignedStudents ?? [];
  const students = allAssignedStudents.filter(
    (student) => student.class_id === selectedClass.id,
  );
  const studentIds = students.map((student) => student.id);
  const assignedStudentIds = allAssignedStudents.map((student) => student.id);
  const { data: todayAttendance, error: todayAttendanceError } =
    assignedStudentIds.length > 0
      ? await supabase
          .from("attendance")
          .select("status")
          .eq("date", today)
          .in("student_id", assignedStudentIds)
      : { data: [], error: null };
  if (todayAttendanceError) {
    throw new Error(
      `Gagal membaca ringkasan absensi hari ini: ${todayAttendanceError.message}`,
    );
  }

  const counts = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 };
  for (const record of todayAttendance ?? []) counts[record.status] += 1;
  const studentCountByClass = new Map<string, number>();
  for (const student of allAssignedStudents) {
    studentCountByClass.set(
      student.class_id,
      (studentCountByClass.get(student.class_id) ?? 0) + 1,
    );
  }

  const attendanceQuery =
    studentIds.length > 0
      ? await supabase
          .from("attendance")
          .select("student_id, status, check_in_at, check_out_at, note")
          .eq("date", selectedDate)
          .in("student_id", studentIds)
      : { data: [], error: null };
  if (attendanceQuery.error) {
    throw new Error(`Gagal membaca status absensi: ${attendanceQuery.error.message}`);
  }
  const attendanceByStudent = new Map(
    (attendanceQuery.data ?? []).map((item) => [item.student_id, item]),
  );

  return (
    <main className="mx-auto max-w-6xl space-y-5">
      <section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-r from-[#123caa] via-[#1658d5] to-[#2783ed] px-5 py-7 text-white shadow-xl shadow-blue-900/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -top-20 right-[-3rem] -z-10 h-64 w-64 rounded-full border-[32px] border-white/10" />
        <div className="pointer-events-none absolute right-28 bottom-[-8rem] -z-10 h-64 w-64 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-blue-100 uppercase">
              Dashboard Guru
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Selamat datang, {fullName}
            </h1>
            <p className="mt-2 text-sm text-blue-100">
              Ringkasan kelas yang ditugaskan ·{" "}
              {new Date(`${today}T12:00:00+07:00`).toLocaleDateString(
                "id-ID",
                { timeZone: "Asia/Jakarta", dateStyle: "long" },
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
          <Link
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-blue-800 shadow-sm transition hover:bg-blue-50"
            href={`/absensi-manual?class_id=${encodeURIComponent(selectedClass.id)}&date=${selectedDate}`}
          >
            <ClipboardCheck className="h-4 w-4" />
            Catat absensi
          </Link>
          <Link
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/40 bg-blue-900/20 px-4 text-sm font-bold text-white transition hover:bg-blue-900/35"
            href="/scanner"
          >
            <QrCode className="h-4 w-4" />
            Scanner QR
          </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryCard label="Kelas ditugaskan" value={availableClasses.length} />
        <SummaryCard label="Siswa aktif" value={allAssignedStudents.length} />
        {Object.entries(statusNames).map(([status, label]) => (
          <SummaryCard
            key={status}
            label={`Status ${label.toLowerCase()} hari ini`}
            value={counts[status as keyof typeof counts]}
          />
        ))}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-[0_4px_18px_rgba(27,54,93,0.04)]">
        <h2 className="font-semibold text-foreground">Kelas yang ditugaskan</h2>
        <ul className="mt-3 divide-y divide-border">
          {availableClasses.map((classItem) => (
            <li
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              key={classItem.id}
            >
              <span className="font-semibold text-foreground">
                Kelas {classItem.name}
              </span>
              <span className="text-muted-foreground">
                {studentCountByClass.get(classItem.id) ?? 0} siswa aktif
              </span>
              <Link
                className="text-blue-700 underline underline-offset-2"
                href={`/dashboard?class_id=${classItem.id}&date=${today}`}
              >
                Lihat absensi
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <form className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-end" method="get">
        <label className="min-w-0 flex-1 space-y-1.5">
          <span className="block text-xs font-semibold text-muted-foreground">
            KELAS
          </span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/40"
            defaultValue={selectedClass.id}
            name="class_id"
          >
            {availableClasses.map((classItem) => (
              <option key={classItem.id} value={classItem.id}>
                {classItem.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-semibold text-muted-foreground">
            TANGGAL
          </span>
          <input
            className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/40 sm:w-44"
            defaultValue={selectedDate}
            name="date"
            type="date"
          />
        </label>
        <button
          className="h-11 rounded-xl bg-foreground px-5 text-sm font-semibold text-background"
          type="submit"
        >
          Tampilkan
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-1 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="font-semibold text-foreground">
              Kelas {selectedClass.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {new Date(`${selectedDate}T12:00:00+07:00`).toLocaleDateString(
                "id-ID",
                { timeZone: "Asia/Jakarta", dateStyle: "long" },
              )}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            {students?.length ?? 0} siswa aktif
          </p>
        </div>
        {(students?.length ?? 0) === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Tidak ada siswa aktif di kelas ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Masuk</th>
                  <th className="px-4 py-3">Pulang</th>
                  <th className="px-4 py-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(students ?? []).map((student) => {
                  const record = attendanceByStudent.get(student.id);
                  return (
                    <tr key={student.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {student.full_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          NIS {student.nis}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {record ? (
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[record.status]}`}>
                            {statusNames[record.status]}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Belum ada catatan
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                        {record?.check_in_at
                          ? new Date(record.check_in_at).toLocaleTimeString(
                              "id-ID",
                              {
                                timeZone: "Asia/Jakarta",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                        {record?.check_out_at
                          ? new Date(record.check_out_at).toLocaleTimeString(
                              "id-ID",
                              {
                                timeZone: "Asia/Jakarta",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )
                          : "—"}
                      </td>
                      <td className="max-w-56 px-4 py-3 text-xs text-muted-foreground">
                        {record?.note || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Daftar ini hanya untuk melihat catatan. Guru dapat mencatat absensi
        melalui Absensi Manual atau Scanner untuk kelas yang ditugaskan.
      </p>
    </main>
  );
}

function TeacherPageHeading() {
  return (
    <div>
      <p className="text-sm font-semibold tracking-wide text-blue-700">
        DASHBOARD GURU
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        Kehadiran siswa
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Pilih kelas dan tanggal untuk melihat catatan absensi.
      </p>
    </div>
  );
}
