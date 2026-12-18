"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  deleteClassScheduleAction,
  saveClassScheduleAction,
} from "@/app/actions/class-schedules";
import type { Class, ClassSchedule } from "@/types/database";

const DAYS = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
  { value: 7, label: "Minggu" },
];

interface ClassScheduleAdminProps {
  classes: Class[];
  selectedClassId: string;
  schedules: ClassSchedule[];
  isAdmin: boolean;
}

export function ClassScheduleAdmin({
  classes,
  selectedClassId,
  schedules,
  isAdmin,
}: ClassScheduleAdminProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<ClassSchedule | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const changeClass = (classId: string) => {
    const query = classId ? `?class_id=${encodeURIComponent(classId)}` : "";
    router.push(`/jadwal${query}`);
    setEditing(null);
    setError(null);
    setSuccess(null);
  };

  const submitSchedule = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    const result = await saveClassScheduleAction(
      new FormData(event.currentTarget),
    );
    setLoading(false);

    if (!result.success) {
      setError(result.error ?? "Jadwal tidak dapat disimpan.");
      return;
    }

    setSuccess(result.message ?? "Jadwal berhasil disimpan.");
    setEditing(null);
    router.refresh();
  };

  const removeSchedule = async (schedule: ClassSchedule) => {
    if (!window.confirm(`Hapus jadwal ${schedule.subject_name}?`)) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    const result = await deleteClassScheduleAction(schedule.id);
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Jadwal tidak dapat dihapus.");
      return;
    }
    setSuccess(result.message ?? "Jadwal berhasil dihapus.");
    setEditing(null);
    router.refresh();
  };

  const selectedClass = classes.find(
    (classItem) => classItem.id === selectedClassId,
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Jadwal Pelajaran
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isAdmin
            ? "Atur jadwal mingguan untuk setiap kelas."
            : "Atur jadwal mingguan untuk kelas yang ditugaskan kepada Anda."}{" "}
          Jadwal yang disimpan akan terlihat di dashboard siswa kelas tersebut.
        </p>
        {!isAdmin && (
          <p className="mt-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm leading-5 text-blue-900">
            Daftar ini menampilkan kelas yang ditugaskan kepada akun Anda. Satu
            akun guru dapat ditugaskan ke beberapa kelas oleh administrator
            melalui menu Kelas.
          </p>
        )}
      </header>

      {error && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {success}
        </div>
      )}

      {classes.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <h2 className="font-semibold text-foreground">
            {isAdmin ? "Belum ada kelas" : "Belum ada kelas yang ditugaskan"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {isAdmin
              ? "Buat kelas terlebih dahulu sebelum mengatur jadwal pelajaran."
              : "Hubungi administrator untuk menugaskan akun Anda ke kelas yang perlu dikelola."}
          </p>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <label
              htmlFor="schedule-class"
              className="block text-sm font-medium text-foreground"
            >
              Pilih kelas
            </label>
            <select
              id="schedule-class"
              value={selectedClassId}
              onChange={(event) => changeClass(event.target.value)}
              className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm sm:max-w-sm"
            >
              {classes.map((classItem) => (
                <option key={classItem.id} value={classItem.id}>
                  {classItem.name} · Tingkat {classItem.grade}
                </option>
              ))}
            </select>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <h2 className="font-semibold text-foreground">
              {editing ? "Ubah jadwal" : "Tambah jadwal"}
              {selectedClass ? ` · ${selectedClass.name}` : ""}
            </h2>
            <form
              key={editing?.id ?? `${selectedClassId}-new`}
              onSubmit={submitSchedule}
              className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input
                type="hidden"
                name="class_id"
                value={selectedClassId}
              />
              {editing && (
                <input type="hidden" name="id" value={editing.id} />
              )}
              <div>
                <label
                  htmlFor="schedule-day"
                  className="block text-sm font-medium text-foreground"
                >
                  Hari
                </label>
                <select
                  id="schedule-day"
                  name="day_of_week"
                  defaultValue={editing?.day_of_week ?? 1}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                >
                  {DAYS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="schedule-period"
                  className="block text-sm font-medium text-foreground"
                >
                  Jam pelajaran
                </label>
                <input
                  id="schedule-period"
                  name="lesson_number"
                  type="number"
                  min={1}
                  max={20}
                  required
                  defaultValue={editing?.lesson_number ?? 1}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="schedule-start"
                  className="block text-sm font-medium text-foreground"
                >
                  jam Mulai
                </label>
                <input
                  id="schedule-start"
                  name="start_time"
                  type="text"
                  pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  maxLength={5}
                  required
                  defaultValue={editing?.start_time.slice(0, 5) ?? ""}
                  placeholder="13:00"
                  aria-describedby="schedule-time-format"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="schedule-end"
                  className="block text-sm font-medium text-foreground"
                >
                  Jam Selesai
                </label>
                <input
                  id="schedule-end"
                  name="end_time"
                  type="text"
                  pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  maxLength={5}
                  required
                  defaultValue={editing?.end_time.slice(0, 5) ?? ""}
                  placeholder="14:00"
                  aria-describedby="schedule-time-format"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <p
                id="schedule-time-format"
                className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4"
              >
                Gunakan format HH:MM, misalnya 13:00, 15:30, atau 00:00.
              </p>
              <div className="sm:col-span-2">
                <label
                  htmlFor="schedule-subject"
                  className="block text-sm font-medium text-foreground"
                >
                  Mata pelajaran
                </label>
                <input
                  id="schedule-subject"
                  name="subject_name"
                  type="text"
                  maxLength={100}
                  required
                  defaultValue={editing?.subject_name ?? ""}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="schedule-teacher"
                  className="block text-sm font-medium text-foreground"
                >
                  Nama guru (opsional)
                </label>
                <input
                  id="schedule-teacher"
                  name="teacher_name"
                  type="text"
                  maxLength={100}
                  defaultValue={editing?.teacher_name ?? ""}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="schedule-room"
                  className="block text-sm font-medium text-foreground"
                >
                  Ruang (opsional)
                </label>
                <input
                  id="schedule-room"
                  name="room"
                  type="text"
                  maxLength={50}
                  defaultValue={editing?.room ?? ""}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:opacity-60"
                >
                  {loading
                    ? "Menyimpan..."
                    : editing
                      ? "Simpan perubahan"
                      : "Tambah jadwal"}
                </button>
                {editing && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEditing(null);
                      setError(null);
                    }}
                    className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground disabled:opacity-60"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-semibold text-foreground">
                Jadwal {selectedClass?.name}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3">Hari</th>
                    <th className="px-5 py-3">Jam</th>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-5 py-3">Mata pelajaran</th>
                    <th className="px-5 py-3">Guru</th>
                    <th className="px-5 py-3">Ruang</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {schedules.map((schedule) => (
                    <tr key={schedule.id}>
                      <td className="whitespace-nowrap px-5 py-3">
                        {DAYS.find((day) => day.value === schedule.day_of_week)
                          ?.label ?? "-"}
                      </td>
                      <td className="px-5 py-3">{schedule.lesson_number}</td>
                      <td className="whitespace-nowrap px-5 py-3">
                        {schedule.start_time.slice(0, 5)}–
                        {schedule.end_time.slice(0, 5)}
                      </td>
                      <td className="px-5 py-3 font-medium">
                        {schedule.subject_name}
                      </td>
                      <td className="px-5 py-3">
                        {schedule.teacher_name || "-"}
                      </td>
                      <td className="px-5 py-3">{schedule.room || "-"}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setEditing(schedule);
                              setError(null);
                              setSuccess(null);
                            }}
                            className="rounded-md px-2.5 py-1 text-xs font-medium text-primary hover:bg-muted"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => removeSchedule(schedule)}
                            className="rounded-md px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {schedules.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-8 text-center text-muted-foreground"
                      >
                        Belum ada jadwal untuk kelas ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
