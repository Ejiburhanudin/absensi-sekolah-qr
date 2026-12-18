"use client";

import { useEffect, useState } from "react";
import {
  getJakartaScheduleDay,
  getMillisecondsUntilNextJakartaDay,
} from "@/lib/schedules/jakarta-day";
import type { ClassSchedule } from "@/types/database";

type StudentScheduleItem = Pick<
  ClassSchedule,
  | "id"
  | "day_of_week"
  | "lesson_number"
  | "start_time"
  | "end_time"
  | "subject_name"
  | "teacher_name"
  | "room"
>;

const DAY_NAMES: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

export function StudentTodaySchedule({
  className,
  schedules,
  initialDay,
}: {
  className: string;
  schedules: StudentScheduleItem[];
  initialDay: number;
}) {
  const [day, setDay] = useState(initialDay);

  useEffect(() => {
    let timeoutId: number;

    function updateAndScheduleNextDay() {
      setDay(getJakartaScheduleDay());
      timeoutId = window.setTimeout(
        updateAndScheduleNextDay,
        getMillisecondsUntilNextJakartaDay(),
      );
    }

    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timeoutId);
      updateAndScheduleNextDay();
    }

    timeoutId = window.setTimeout(
      updateAndScheduleNextDay,
      getMillisecondsUntilNextJakartaDay(),
    );
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const todaySchedules = schedules.filter(
    (schedule) => schedule.day_of_week === day,
  );
  const todayName = DAY_NAMES[day] ?? "hari ini";

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-semibold text-foreground">
          Jadwal pelajaran hari {todayName}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Jadwal kelas {className} untuk hari ini.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead className="bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Jam pelajaran</th>
              <th className="px-5 py-3">Waktu</th>
              <th className="px-5 py-3">Mata pelajaran</th>
              <th className="px-5 py-3">Guru</th>
              <th className="px-5 py-3">Ruang</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {todaySchedules.map((schedule) => (
              <tr key={schedule.id}>
                <td className="px-5 py-3">{schedule.lesson_number}</td>
                <td className="whitespace-nowrap px-5 py-3">
                  {schedule.start_time.slice(0, 5)}–
                  {schedule.end_time.slice(0, 5)}
                </td>
                <td className="px-5 py-3 font-medium">
                  {schedule.subject_name}
                </td>
                <td className="px-5 py-3">{schedule.teacher_name || "-"}</td>
                <td className="px-5 py-3">{schedule.room || "-"}</td>
              </tr>
            ))}
            {todaySchedules.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-8 text-center text-muted-foreground"
                >
                  Belum ada jadwal untuk hari {todayName}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
