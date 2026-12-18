import { z } from "zod";

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format waktu harus HH:MM.");

export const classScheduleIdSchema = z.uuid();

export const classScheduleSchema = z
  .object({
    id: classScheduleIdSchema.optional(),
    class_id: z.uuid("Pilih kelas yang valid."),
    day_of_week: z.coerce.number().int().min(1).max(7),
    lesson_number: z.coerce.number().int().min(1).max(20),
    start_time: timeSchema,
    end_time: timeSchema,
    subject_name: z
      .string()
      .trim()
      .min(1, "Nama mata pelajaran wajib diisi.")
      .max(100, "Nama mata pelajaran maksimal 100 karakter."),
    teacher_name: z.string().trim().max(100).default(""),
    room: z.string().trim().max(50).default(""),
  })
  .refine((value) => value.end_time > value.start_time, {
    path: ["end_time"],
    message: "Jam selesai harus setelah jam mulai.",
  });
