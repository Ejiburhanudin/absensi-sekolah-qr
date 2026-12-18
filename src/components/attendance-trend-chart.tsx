"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyAttendancePoint } from "@/lib/attendance/class-analytics";

export function AttendanceTrendChart({
  data,
}: {
  data: DailyAttendancePoint[];
}) {
  const schoolDayCount = data.filter(
    (point) => point.attendanceRate !== null,
  ).length;

  if (schoolDayCount === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Belum ada data hari sekolah untuk ditampilkan.
      </div>
    );
  }

  return (
    <div aria-label="Grafik persentase kehadiran 30 hari terakhir" role="img">
      <ResponsiveContainer height={260} minWidth={0} width="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 12, bottom: 4, left: -18 }}
        >
          <CartesianGrid stroke="#e4e4e7" strokeDasharray="4 4" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="label"
            interval={4}
            tick={{ fill: "#71717a", fontSize: 11 }}
            tickLine={false}
          />
          <YAxis
            axisLine={false}
            domain={[0, 100]}
            tick={{ fill: "#71717a", fontSize: 11 }}
            tickFormatter={(value: number) => `${value}%`}
            tickLine={false}
            width={48}
          />
          <Tooltip
            formatter={(value) =>
              value === null || value === undefined
                ? ["—", "Kehadiran"]
                : [`${value}%`, "Kehadiran"]
            }
            labelFormatter={(_label, payload) =>
              payload[0]?.payload.date ?? ""
            }
          />
          <Line
            activeDot={{ r: 5, fill: "#2563eb" }}
            connectNulls={false}
            dataKey="attendanceRate"
            dot={false}
            name="Kehadiran"
            stroke="#2563eb"
            strokeWidth={3}
            type="monotone"
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="mt-1 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <span className="h-2 w-2 rounded-full bg-blue-600" />
        Siswa hadir atau terlambat pada hari sekolah
      </div>
    </div>
  );
}
