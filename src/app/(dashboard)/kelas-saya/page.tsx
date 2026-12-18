import { AlertTriangle, Users, UserX } from "lucide-react";
import { AttendanceTrendChart } from "@/components/attendance-trend-chart";
import { ParentAccessControls } from "@/components/parent-access-controls";
import { requireRole } from "@/lib/auth";
import {
  addCalendarDays,
  buildClassAttendanceOverview,
} from "@/lib/attendance/class-analytics";
import { getJakartaDateString } from "@/lib/attendance/scan";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Kelas Saya | Absensi Sekolah QR",
};

const statusLabels = [
  { key: "hadir", label: "Hadir", color: "text-emerald-700" },
  { key: "terlambat", label: "Terlambat", color: "text-amber-700" },
  { key: "izin", label: "Izin", color: "text-blue-700" },
  { key: "sakit", label: "Sakit", color: "text-violet-700" },
  { key: "alpa", label: "Alpa", color: "text-rose-700" },
] as const;

export default async function KelasSayaPage({
  searchParams,
}: {
  searchParams: Promise<{ class_id?: string }>;
}) {
  const { user } = await requireRole(["wali_kelas"]);
  const [params, supabase] = await Promise.all([
    searchParams,
    createClient(),
  ]);
  const { data: classes, error: classesError } = await supabase
    .from("classes")
    .select("id, name")
    .eq("homeroom_teacher_id", user.id)
    .order("name");
  if (classesError) {
    throw new Error(`Gagal membaca kelas binaan: ${classesError.message}`);
  }

  const availableClasses = classes ?? [];
  if (availableClasses.length === 0) {
    return (
      <main className="mx-auto max-w-6xl space-y-5">
        <PageHeading />
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            Belum ada kelas yang ditugaskan kepada akun Anda.
          </p>
          <p className="mx-auto mt-2 max-w-2xl leading-6">
            Minta administrator membuka menu Kelas, memilih kelas yang
            ditugaskan kepada Anda, lalu memilih nama Anda pada bagian Wali
            Kelas. Kelas yang dibuat melalui impor CSV tidak otomatis
            ditugaskan ke wali kelas.
          </p>
        </div>
      </main>
    );
  }

  const selectedClass =
    availableClasses.find((item) => item.id === params.class_id) ??
    availableClasses[0];
  const today = getJakartaDateString(new Date());
  const last30Days = addCalendarDays(today, -29);
  const monthStart = `${today.slice(0, 7)}-01`;
  const queryStart = monthStart < last30Days ? monthStart : last30Days;

  const [
    { data: students, error: studentsError },
    { data: settings, error: settingsError },
    { data: holidays, error: holidaysError },
  ] = await Promise.all([
    supabase
      .from("students")
      .select("id, full_name, parent_phone, wa_opt_in")
      .eq("class_id", selectedClass.id)
      .eq("active", true)
      .order("full_name"),
    supabase
      .from("attendance_settings")
      .select("school_days")
      .eq("id", true)
      .maybeSingle(),
    supabase
      .from("holidays")
      .select("date")
      .gte("date", queryStart)
      .lte("date", today),
  ]);
  if (studentsError) {
    throw new Error(`Gagal membaca daftar siswa: ${studentsError.message}`);
  }
  if (settingsError) {
    throw new Error(`Gagal membaca hari sekolah: ${settingsError.message}`);
  }
  if (holidaysError) {
    throw new Error(`Gagal membaca hari libur: ${holidaysError.message}`);
  }
  if (!settings) {
    throw new Error("Pengaturan hari sekolah belum tersedia.");
  }

  const studentIds = (students ?? []).map((student) => student.id);
  const attendanceQuery =
    studentIds.length > 0
      ? await supabase
          .from("attendance")
          .select("student_id, date, status")
          .in("student_id", studentIds)
          .gte("date", queryStart)
          .lte("date", today)
      : { data: [], error: null };
  if (attendanceQuery.error) {
    throw new Error(`Gagal membaca riwayat absensi: ${attendanceQuery.error.message}`);
  }

  const overview = buildClassAttendanceOverview({
    students: students ?? [],
    records: attendanceQuery.data ?? [],
    today,
    monthStart,
    schoolDays: settings.school_days,
    holidayDates: (holidays ?? []).map((holiday) => holiday.date),
  });
  const parentContactByStudent = new Map(
    (students ?? []).map((student) => [
      student.id,
      Boolean(student.parent_phone && student.wa_opt_in),
    ]),
  );

  return (
    <main className="mx-auto max-w-6xl space-y-5">
      <PageHeading />

      <form className="flex flex-col gap-3 sm:flex-row sm:items-end" method="get">
        <label className="w-full space-y-1.5 sm:w-64">
          <span className="block text-xs font-semibold text-muted-foreground">
            KELAS BINAAN
          </span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/40"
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
        <button
          className="h-11 rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground hover:bg-muted"
          type="submit"
        >
          Lihat kelas
        </button>
        <p className="text-sm text-muted-foreground sm:ml-auto sm:pb-2">
          Hari ini,{" "}
          {new Date(`${today}T12:00:00+07:00`).toLocaleDateString("id-ID", {
            timeZone: "Asia/Jakarta",
            dateStyle: "long",
          })}
        </p>
      </form>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {statusLabels.map((status) => (
          <div
            className="rounded-2xl border border-border bg-card p-4 shadow-sm"
            key={status.key}
          >
            <p className={`text-sm font-semibold ${status.color}`}>
              {status.label}
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
              {overview.todayCounts[status.key]}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">hari ini</p>
          </div>
        ))}
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-foreground">
              Tren kehadiran 30 hari
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Persentase siswa hadir atau terlambat pada hari sekolah.
            </p>
          </div>
          <AttendanceTrendChart data={overview.dailyPoints} />
        </div>

        <div className="rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border p-4">
            <div>
              <h2 className="font-semibold text-foreground">Belum scan</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tidak ada catatan absensi hari ini
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <UserX className="h-5 w-5" />
            </span>
          </div>
          {overview.unscannedStudents.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Semua siswa sudah memiliki catatan hari ini.
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {overview.unscannedStudents.map((student) => (
                <li className="px-4 py-3 text-sm font-medium text-foreground" key={student.id}>
                  {student.full_name}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-1 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="font-semibold text-foreground">
              Kehadiran bulan berjalan
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {overview.schoolDayCount} hari sekolah hingga hari ini.
            </p>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-4 w-4" />
            {overview.monthlyStudents.length} siswa aktif
          </p>
        </div>
        {overview.monthlyStudents.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Belum ada siswa aktif di kelas ini.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {overview.monthlyStudents.map((student) => (
              <li
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5"
                key={student.studentId}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {student.fullName}
                    </p>
                    {student.consecutiveAbsence && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        Alpa 3 hari beruntun
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {student.presentDays} dari {overview.schoolDayCount} hari
                    sekolah
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:w-56">
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${student.percentage}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-sm font-bold tabular-nums text-foreground">
                      {student.percentage}%
                    </span>
                  </div>
                  <ParentAccessControls
                    canQueueWa={
                      parentContactByStudent.get(student.studentId) ?? false
                    }
                    studentId={student.studentId}
                    studentName={student.fullName}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function PageHeading() {
  return (
    <div>
      <p className="text-sm font-semibold tracking-wide text-blue-700">
        RINGKASAN KELAS
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        Kelas Saya
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Pantau kehadiran dan tindak lanjuti siswa kelas binaan.
      </p>
    </div>
  );
}
