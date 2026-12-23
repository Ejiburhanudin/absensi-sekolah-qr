"use client";

import { useState } from "react";

type Point = {
  date: string;
  label: string;
  attendanceRate: number | null;
};

const TICKS = [100, 75, 50, 25, 0];

export function AttendanceTrendChart({ data }: { data: Point[] }) {
  const [active, setActive] = useState<number | null>(null);

  const rates = data.flatMap((p) =>
    p.attendanceRate === null ? [] : [Number(p.attendanceRate)],
  );
  if (rates.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        Belum ada data kehadiran.
      </p>
    );
  }

  const average = Math.round(rates.reduce((a, b) => a + b, 0) / rates.length);
  const highest = Math.round(Math.max(...rates));
  const point = active === null ? null : data[active];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-8">
          <div>
            <p className="text-xs text-muted-foreground">Rata-rata</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">{average}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Tertinggi</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">{highest}%</p>
          </div>
        </div>
        <p className="text-sm font-medium text-blue-700" aria-live="polite">
          {point
            ? `${point.label}: ${
                point.attendanceRate === null
                  ? "tidak ada data"
                  : `${Math.round(Number(point.attendanceRate))}% hadir`
              }`
            : "Sorot batang untuk detail"}
        </p>
      </div>

      <div className="flex gap-2">
        <div className="flex h-56 flex-col justify-between text-right text-[11px] leading-none text-muted-foreground">
          {TICKS.map((tick) => (
            <span key={tick}>{tick}%</span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-56" onPointerLeave={() => setActive(null)}>
            <div className="absolute inset-0 flex flex-col justify-between">
              {TICKS.map((tick) => (
                <div key={tick} className="border-t border-border" />
              ))}
            </div>
            <div className="relative flex h-full gap-[3px]">
              {data.map((p, i) => (
                <button
                  key={p.date}
                  type="button"
                  aria-label={`${p.label}: ${
                    p.attendanceRate === null ? "tidak ada data" : `${p.attendanceRate}%`
                  }`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  className={`flex h-full min-w-0 flex-1 items-end rounded-t-sm ${
                    active === i ? "bg-blue-50" : ""
                  }`}
                >
                  {p.attendanceRate !== null && (
                    <span
                      className={`block w-full rounded-t ${
                        active === i ? "bg-blue-800" : "bg-blue-600"
                      }`}
                      style={{ height: `${Number(p.attendanceRate)}%`, minHeight: 2 }}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2 flex gap-[3px] text-[11px] text-muted-foreground">
            {data.map((p, i) => (
              <span key={p.date} className="min-w-0 flex-1 whitespace-nowrap">
                {i % 5 === 0 ? p.label : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}