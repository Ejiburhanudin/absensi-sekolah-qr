import { z } from "zod";
import { normalizePhone } from "../lib/phone.ts";

export const schoolAnnouncementSchema = z
  .object({
    id: z.uuid().optional(),
    title: z.string().trim().min(1, "Judul wajib diisi.").max(160),
    body: z.string().trim().min(1, "Isi wajib diisi.").max(5000),
    kind: z.enum(["announcement", "task"]),
    target_class_id: z
      .union([z.uuid(), z.literal("")])
      .transform((value) => value || null),
    due_date: z
      .union([z.iso.date(), z.literal("")])
      .transform((value) => value || null),
    published: z.boolean(),
  })
  .refine((value) => value.kind === "task" || value.due_date === null, {
    message: "Tenggat waktu hanya tersedia untuk tugas.",
    path: ["due_date"],
  });

export const studentGuardianContactSchema = z.object({
  parent_name: z
    .string()
    .trim()
    .max(100, "Nama orang tua/wali maksimal 100 karakter.")
    .transform((value) => value || null),
  parent_phone: z
    .string()
    .trim()
    .min(1, "Nomor WhatsApp wajib diisi.")
    .max(40, "Nomor WhatsApp terlalu panjang.")
    .transform(normalizePhone)
    .refine((value) => /^62\d{9,13}$/.test(value), {
      message: "Masukkan nomor WhatsApp Indonesia yang valid.",
    }),
});

export const studentNotificationIdSchema = z.uuid();
export const schoolAnnouncementIdSchema = z.uuid();

export type SchoolAnnouncementInput = z.infer<
  typeof schoolAnnouncementSchema
>;
export type StudentGuardianContactInput = z.infer<
  typeof studentGuardianContactSchema
>;
