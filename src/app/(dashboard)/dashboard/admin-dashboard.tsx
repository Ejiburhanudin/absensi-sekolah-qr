import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Clock3,
  FileText,
  QrCode,
  Users,
  UserRound,
} from "lucide-react";
import { AttendanceTrendChart } from "@/components/attendance-trend-chart";
import { DashboardAutoRefresh } from "@/components/dashboard-auto-refresh";
import { requireRole } from "@/lib/auth";
import { getJakartaDateString } from "@/lib/attendance/scan";
import { createClient } from "@/lib/supabase/server";

const summaryCards = [
  { key: "total_students", title: "Total siswa", color: "text-slate-800" },
  { key: "hadir", title: "Hadir", color: "text-emerald-700" },
  { key: "terlambat", title: "Terlambat", color: "text-amber-700" },
  { key: "izin", title: "Izin", color: "text-blue-700" },
  { key: "sakit", title: "Sakit", color: "text-violet-700" },
  { key: "alpa", title: "Alpa", color: "text-rose-700" },
  { key: "belum_scan", title: "Belum scan", color: "text-slate-700" },
] as const;

export async function AdminDashboard() {
  const { profile } = await requireRole(["admin"]);
  const supabase = await createClient();
  const today = getJakartaDateString(new Date());
  const monthStart = `${today.slice(0, 7)}-01`;
  const [
    { data: summaryData, error: summaryError },
    { data: classData, error: classError },
    { data: trendData, error: trendError },
    { data: lateData, error: lateError },
    { data: settings, error: settingsError },
  ] = await Promise.all([
    supabase.rpc("get_admin_attendance_summary", { p_date: today }),
    supabase.rpc("get_admin_class_attendance", { p_date: today }),
    supabase.rpc("get_admin_attendance_trend", { p_end_date: today }),
    supabase.rpc("get_admin_late_students", {
      p_start_date: monthStart,
      p_end_date: today,
    }),
    supabase
      .from("attendance_settings")
      .select("school_name")
      .eq("id", true)
      .maybeSingle(),
  ]);
  if (summaryError) {
    throw new Error(`Gagal memuat ringkasan dashboard: ${summaryError.message}`);
  }
  if (classError) {
    throw new Error(`Gagal memuat kehadiran per kelas: ${classError.message}`);
  }
  if (trendError) {
    throw new Error(`Gagal memuat tren kehadiran: ${trendError.message}`);
  }
  if (lateError) {
    throw new Error(`Gagal memuat keterlambatan siswa: ${lateError.message}`);
  }
  if (settingsError) {
    throw new Error(`Gagal membaca identitas sekolah: ${settingsError.message}`);
  }
  const summary = summaryData?.[0];
  if (!summary) {
    throw new Error("Fungsi ringkasan tidak mengembalikan data.");
  }

  const chartData = (trendData ?? []).map((point) => ({
    date: point.attendance_date,
    label: `${point.attendance_date.slice(8, 10)}/${point.attendance_date.slice(5, 7)}`,
    attendanceRate: point.attendance_percentage,
  }));
  const schoolName = settings?.school_name || "Dashboard sekolah";

  return (
    <main className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold tracking-wide text-blue-700">
            DASHBOARD ADMIN
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {schoolName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan kehadiran hari ini ·{" "}
            {new Date(`${today}T12:00:00+07:00`).toLocaleDateString("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "long",
            })}
          </p>
        </div>
        <DashboardAutoRefresh />
      </header>

      <section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-r from-[#123caa] via-[#1658d5] to-[#2783ed] px-5 py-7 text-white shadow-xl shadow-blue-900/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -top-20 right-[-3rem] -z-10 h-64 w-64 rounded-full border-[32px] border-white/10" />
        <div className="pointer-events-none absolute right-28 bottom-[-8rem] -z-10 h-64 w-64 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.18em] text-blue-100 uppercase">
              Portal administrasi sekolah
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Selamat datang, {profile.full_name}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100">
              Pantau aktivitas absensi dan kelola data sekolah dari satu
              tempat. Ringkasan kehadiran diperbarui otomatis.
            </p>
          </div>
          <Link
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-blue-800 shadow-sm transition hover:bg-blue-50"
            href="/scanner"
          >
            <QrCode className="h-4 w-4" />
            Buka scanner
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section
        aria-label="Akses cepat"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            href: "/siswa",
            title: "Data siswa",
            detail: "Kelola siswa dan kartu QR",
            icon: UserRound,
            color: "bg-blue-50 text-blue-700",
          },
          {
            href: "/kelas",
            title: "Data kelas",
            detail: "Atur kelas dan wali kelas",
            icon: Building2,
            color: "bg-violet-50 text-violet-700",
          },
          {
            href: "/laporan",
            title: "Laporan",
            detail: "Tinjau dan ekspor absensi",
            icon: FileText,
            color: "bg-amber-50 text-amber-700",
          },
          {
            href: "/scanner",
            title: "Scanner QR",
            detail: "Catat kehadiran siswa",
            icon: QrCode,
            color: "bg-emerald-50 text-emerald-700",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
              href={item.href}
              key={item.href}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.color}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-foreground">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  {item.detail}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          );
        })}
      </section>

      <section
        aria-label="Ringkasan absensi hari ini"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7"
      >
        {summaryCards.map((card) => (
          <div
            className="rounded-2xl border border-border bg-card p-4 shadow-[0_4px_18px_rgba(27,54,93,0.04)] transition hover:shadow-md"
            key={card.key}
          >
            <p className={`text-xs font-semibold sm:text-sm ${card.color}`}>
              {card.title}
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
              {summary[card.key]}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">hari ini</p>
          </div>
        ))}
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.8fr)]">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-[0_4px_18px_rgba(27,54,93,0.04)] sm:p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-foreground">
              Tren kehadiran 30 hari
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Persentase hadir dan terlambat pada hari sekolah.
            </p>
          </div>
          <AttendanceTrendChart data={chartData} />
        </div>

        <div className="rounded-2xl border border-border bg-card shadow-[0_4px_18px_rgba(27,54,93,0.04)]">
          <div className="flex items-center justify-between border-b border-border p-4">
            <div>
              <h2 className="font-semibold text-foreground">
                Keterlambatan terbanyak
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Bulan ini · 10 siswa teratas
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Clock3 className="h-5 w-5" />
            </span>
          </div>
          {!lateData || lateData.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Belum ada keterlambatan pada bulan ini.
            </p>
          ) : (
            <ol className="divide-y divide-border">
              {lateData.map((student, index) => (
                <li
                  className="flex items-center gap-3 px-4 py-3"
                  key={student.student_id}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {student.student_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Kelas {student.class_name}
                    </p>
                  </div>
                  <span className="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    {student.late_count} kali
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-[0_4px_18px_rgba(27,54,93,0.04)]">
        <div className="flex items-center justify-between border-b border-border p-4 sm:px-5">
          <div>
            <h2 className="font-semibold text-foreground">
              Kehadiran per kelas hari ini
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Persentase = hadir dan terlambat dibandingkan siswa aktif.
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Users className="h-5 w-5" />
          </span>
        </div>
        {!classData || classData.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Belum ada kelas pada tahun ajaran aktif.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {classData.map((classRow) => (
              <li
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5"
                key={classRow.class_id}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="font-semibold text-foreground">
                    {classRow.class_name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {classRow.total_students} siswa
                  </span>
                </div>
                <div className="flex items-center gap-3 sm:w-64">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${classRow.attendance_percentage}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-sm font-bold tabular-nums text-foreground">
                    {classRow.attendance_percentage}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground sm:w-[340px] sm:justify-end">
                  <span>H {classRow.hadir}</span>
                  <span>T {classRow.terlambat}</span>
                  <span>I {classRow.izin}</span>
                  <span>S {classRow.sakit}</span>
                  <span>A {classRow.alpa}</span>
                  <span className="inline-flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {classRow.total_students -
                      classRow.hadir -
                      classRow.terlambat -
                      classRow.izin -
                      classRow.sakit -
                      classRow.alpa}{" "}
                    belum
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
