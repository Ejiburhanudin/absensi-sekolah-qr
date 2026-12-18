import { z } from "zod";
import type { AttendanceStatus } from "@/types/database";

export const manualEntrySchema = z.object({
  student_id: z.uuid(),
  status: z.enum(["", "hadir", "terlambat", "izin", "sakit", "alpa"]),
  note: z.string().max(1000),
});

export type ManualAttendanceEntry = z.infer<typeof manualEntrySchema>;

export interface ManualAttendanceRecord {
  student_id: string;
  date: string;
  status: AttendanceStatus;
  note: string | null;
  recorded_by: string;
  source: "manual";
}

export interface ManualAttendanceRepository {
  upsert(records: ManualAttendanceRecord[]): Promise<void>;
}

type SelectedManualAttendanceEntry = Omit<ManualAttendanceEntry, "status"> & {
  status: AttendanceStatus;
};

export async function saveManualAttendanceBatch({
  entries,
  date,
  recordedBy,
  existingAttendance,
  repository,
}: {
  entries: ManualAttendanceEntry[];
  date: string;
  recordedBy: string;
  existingAttendance: Array<{ student_id: string; status: AttendanceStatus }>;
  repository: ManualAttendanceRepository;
}): Promise<number> {
  const previousStatus = new Map(
    existingAttendance.map((record) => [record.student_id, record.status]),
  );
  const records = entries
    .filter(
      (entry): entry is SelectedManualAttendanceEntry => entry.status !== "",
    )
    .map((entry): ManualAttendanceRecord => {
      const note = entry.note.trim();
      const previous = previousStatus.get(entry.student_id);
      if (
        previous === "alpa" &&
        (entry.status === "izin" || entry.status === "sakit") &&
        note.length === 0
      ) {
        throw new Error(
          "Catatan wajib diisi saat mengoreksi status alpa menjadi izin atau sakit.",
        );
      }

      return {
        student_id: entry.student_id,
        date,
        status: entry.status,
        note: note || null,
        recorded_by: recordedBy,
        source: "manual",
      };
    });

  if (records.length > 0) {
    await repository.upsert(records);
  }
  return records.length;
}
