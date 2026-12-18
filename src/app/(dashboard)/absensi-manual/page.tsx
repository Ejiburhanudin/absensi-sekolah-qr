import { z } from "zod";
import { saveManualAttendance } from "@/app/(dashboard)/absensi-manual/actions";
import { requireRole } from "@/lib/auth";
import { getJakartaDateString } from "@/lib/attendance/scan";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Absensi Manual | Absensi Sekolah QR",
};

const dateSchema = z.iso.date();
const statuses = [
  { value: "", label: "Belum dicatat" },
  { value: "hadir", label: "Hadir" },
  { value: "terlambat", label: "Terlambat" },
  { value: "izin", label: "Izin" },
  { value: "sakit", label: "Sakit" },
  { value: "alpa", label: "Alpa" },
] as const;

export default async function AbsensiManualPage({
  searchParams,
}: {
  searchParams: Promise<{
    class_id?: string;
    date?: string;
    saved?: string;
  }>;
}) {
  const { user } = await requireRole(["wali_kelas", "guru"]);
  const params = await searchParams;
  const supabase = await createClient();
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
      <PageFrame>
        <EmptyState message="Belum ada kelas yang ditugaskan kepada akun Anda. Minta administrator membuka menu Kelas dan memilih akun Anda pada bagian penugasan kelas." />
      </PageFrame>
    );
  }

  const selectedClass =
    availableClasses.find((item) => item.id === params.class_id) ??
    availableClasses[0];
  const requestedUnauthorizedClass =
    Boolean(params.class_id) &&
    !availableClasses.some((item) => item.id === params.class_id);
  const date = dateSchema.safeParse(params.date);
  const selectedDate = date.success
    ? date.data
    : getJakartaDateString(new Date());

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id, nis, full_name")
    .eq("class_id", selectedClass.id)
    .eq("active", true)
    .order("full_name");
  if (studentsError) {
    throw new Error(`Gagal membaca daftar siswa: ${studentsError.message}`);
  }

  const studentIds = (students ?? []).map((student) => student.id);
  const attendanceQuery =
    studentIds.length > 0
      ? await supabase
          .from("attendance")
          .select("id, student_id, status, note")
          .eq("date", selectedDate)
          .in("student_id", studentIds)
      : { data: [], error: null };
  if (attendanceQuery.error) {
    throw new Error(`Gagal membaca absensi: ${attendanceQuery.error.message}`);
  }

  const attendanceRecords = attendanceQuery.data ?? [];
  const historiesQuery =
    attendanceRecords.length > 0
      ? await supabase.rpc("get_attendance_audit_history", {
          p_attendance_ids: attendanceRecords.map((record) => record.id),
        })
      : { data: [], error: null };
  if (historiesQuery.error) {
    throw new Error(
      `Gagal membaca riwayat perubahan absensi: ${historiesQuery.error.message}`,
    );
  }
  const historyByAttendance = new Map<
    string,
    Array<{
      attendance_id: string;
      actor_id: string | null;
      actor_name: string;
      actor_role: "admin" | "guru" | "wali_kelas" | "siswa" | null;
      action: "insert" | "update" | "delete";
      old_status: "hadir" | "terlambat" | "izin" | "sakit" | "alpa" | null;
      new_status: "hadir" | "terlambat" | "izin" | "sakit" | "alpa" | null;
      occurred_at: string;
    }>
  >();
  for (const history of historiesQuery.data ?? []) {
    const entries = historyByAttendance.get(history.attendance_id) ?? [];
    entries.push(history);
    historyByAttendance.set(history.attendance_id, entries);
  }

  const attendanceByStudent = new Map(
    attendanceRecords.map((item) => [item.student_id, item]),
  );
  const savedCount = z.coerce.number().int().nonnegative().safeParse(params.saved);

  return (
    <PageFrame>
      <div>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          ABSENSI KELAS
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Absensi manual
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pilih status siswa dan simpan seluruh perubahan dalam satu aksi.
        </p>
      </div>

      {requestedUnauthorizedClass && (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="alert"
        >
          Kelas yang diminta bukan kelas binaan Anda. Menampilkan kelas yang
          diizinkan.
        </p>
      )}
      {savedCount.success && savedCount.data > 0 && (
        <p
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800"
          role="status"
        >
          Absensi {savedCount.data} siswa berhasil disimpan.
        </p>
      )}

      <form
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-end"
        method="get"
      >
        <label className="min-w-0 flex-1 space-y-1.5">
          <span className="block text-xs font-semibold text-muted-foreground">
            KELAS BINAAN
          </span>
          <span className="block text-xs leading-5 text-muted-foreground">
            Kelas yang tersedia mengikuti penugasan administrator. Satu akun
            dapat ditugaskan ke beberapa kelas.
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
                {
                  timeZone: "Asia/Jakarta",
                  dateStyle: "long",
                },
              )}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            {students?.length ?? 0} siswa aktif
          </p>
        </div>

        {(students?.length ?? 0) === 0 ? (
          <EmptyState message="Belum ada siswa aktif di kelas ini." />
        ) : (
          <form action={saveManualAttendance}>
            <input name="class_id" type="hidden" value={selectedClass.id} />
            <input name="date" type="hidden" value={selectedDate} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">Siswa</th>
                    <th className="w-48 px-4 py-3">Status</th>
                    <th className="px-4 py-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(students ?? []).map((student) => {
                    const existing = attendanceByStudent.get(student.id);
                    return (
                      <tr className="align-top" key={student.id}>
                        <td className="px-4 py-3">
                          <input
                            name="student_id"
                            type="hidden"
                            value={student.id}
                          />
                          <p className="font-medium text-foreground">
                            {student.full_name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            NIS {student.nis}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Status ${student.full_name}`}
                            className="h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring/40"
                            defaultValue={existing?.status ?? ""}
                            name="status"
                          >
                            {statuses.map((status) => (
                              <option key={status.value} value={status.value}>
                                {status.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <textarea
                            aria-label={`Catatan ${student.full_name}`}
                            className="min-h-10 w-full resize-y rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/40"
                            defaultValue={existing?.note ?? ""}
                            maxLength={1000}
                            name="note"
                            placeholder="Opsional"
                            rows={1}
                          />
                          {existing && (
                            <AttendanceHistory
                              entries={
                                historyByAttendance.get(existing.id) ?? []
                              }
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs leading-5 text-muted-foreground">
                Koreksi status alpa menjadi izin atau sakit wajib disertai
                catatan. Baris tanpa status tidak mengubah absensi.
              </p>
              <button
                className="h-11 shrink-0 rounded-xl bg-foreground px-5 text-sm font-semibold text-background transition hover:opacity-90"
                type="submit"
              >
                Simpan absensi
              </button>
            </div>
          </form>
        )}
      </section>
    </PageFrame>
  );
}

function AttendanceHistory({
  entries,
}: {
  entries: Array<{
    actor_name: string;
    action: string;
    old_status: string | null;
    new_status: string | null;
    occurred_at: string;
  }>;
}) {
  if (entries.length === 0) return null;

  const statusLabel = (status: string | null) => {
    if (!status) return "belum dicatat";
    return statuses.find((item) => item.value === status)?.label ?? status;
  };

  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-medium text-blue-700">
        Riwayat perubahan ({entries.length})
      </summary>
      <ul className="mt-2 space-y-2 rounded-lg bg-muted/40 p-2.5">
        {entries.map((entry, index) => (
          <li className="leading-5 text-muted-foreground" key={`${entry.occurred_at}-${index}`}>
            <span className="font-medium text-foreground">
              {entry.actor_name}
            </span>{" "}
            {entry.action === "insert"
              ? `mencatat ${statusLabel(entry.new_status)}`
              : entry.action === "delete"
                ? `menghapus catatan ${statusLabel(entry.old_status)}`
                : `mengubah ${statusLabel(entry.old_status)} menjadi ${statusLabel(entry.new_status)}`}{" "}
            ·{" "}
            {new Date(entry.occurred_at).toLocaleString("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "short",
              timeStyle: "short",
            })}{" "}
            WIB
          </li>
        ))}
      </ul>
    </details>
  );
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl space-y-5">{children}</div>;
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
