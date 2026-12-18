import { z } from "zod";

export const attendanceCorrectionStatusSchema = z.enum([
  "hadir",
  "terlambat",
  "izin",
  "sakit",
  "alpa",
]);

export const createCorrectionRequestSchema = z.object({
  attendance_id: z.uuid("Pilih catatan absensi yang valid."),
  requested_status: attendanceCorrectionStatusSchema,
  reason: z
    .string()
    .trim()
    .min(10, "Jelaskan alasan koreksi minimal 10 karakter.")
    .max(1000, "Alasan koreksi maksimal 1000 karakter."),
});

export const reviewCorrectionRequestSchema = z.object({
  request_id: z.uuid("ID permintaan tidak valid."),
  decision: z.enum(["approved", "rejected"]),
  admin_response: z
    .string()
    .trim()
    .max(1000, "Catatan admin maksimal 1000 karakter.")
    .optional()
    .default(""),
});

export const markCorrectionRequestsReadSchema = z.object({
  request_ids: z.array(z.uuid()).min(1).max(100),
});

export function isCorrectionStatusChange(
  currentStatus: string,
  requestedStatus: string,
): boolean {
  return currentStatus !== requestedStatus;
}
