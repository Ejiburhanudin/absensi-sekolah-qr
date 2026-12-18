import { z } from "zod";
import { normalizePhone } from "@/lib/phone";

export { normalizePhone } from "@/lib/phone";

export const classSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().min(1, "Nama kelas wajib diisi"),
  grade: z.coerce.number().int().min(1, "Tingkat kelas minimal 1"),
  academic_year_id: z.string().uuid("Tahun ajaran tidak valid"),
  homeroom_teacher_id: z.string().uuid("Wali kelas tidak valid").nullable().optional(),
});

export const teacherSchema = z.object({
  id: z.uuid().optional(),
  email: z.string().email("Format email tidak valid"),
  full_name: z.string().min(2, "Nama lengkap minimal 2 karakter"),
  role: z.enum(["guru", "wali_kelas", "admin"]),
  phone: z
    .string()
    .optional()
    .transform((val) => (val ? normalizePhone(val) : "")),
});

export const studentSchema = z.object({
  id: z.uuid().optional(),
  nis: z.string().min(1, "NIS wajib diisi"),
  nisn: z.string().nullable().optional(),
  full_name: z.string().min(2, "Nama lengkap minimal 2 karakter"),
  gender: z.enum(["L", "P"], { message: "Jenis kelamin harus L atau P" }),
  class_id: z.string().uuid("Kelas wajib dipilih"),
  parent_name: z.string().nullable().optional(),
  parent_phone: z
    .string()
    .min(1, "Nomor WhatsApp orang tua wajib diisi")
    .transform((val) => normalizePhone(val))
    .refine((val) => /^62\d{9,13}$/.test(val), {
      message: "Nomor WhatsApp harus valid (format 62xxxxxxxxxx, 10-14 digit)",
    }),
  wa_opt_in: z.boolean().default(true),
  active: z.boolean().default(true),
});

export const studentImportRowsSchema = z
  .array(
    z.object({
      nis: z.string().trim().min(1).max(64),
      nisn: z.string().trim().max(64).optional(),
      nama: z.string().trim().max(200),
      jenis_kelamin: z.string().trim().max(20),
      kelas: z.string().trim().max(100),
      nama_ortu: z.string().trim().max(200).optional(),
      no_wa_ortu: z.string().trim().max(40),
    }),
  )
  .min(1, "Tidak ada data untuk diimpor.")
  .max(500, "Impor dibatasi maksimal 500 siswa per proses.");

export const bulkPromoteSchema = z.object({
  source_class_id: z.string().uuid("Kelas asal tidak valid"),
  target_class_id: z.string().uuid("Kelas tujuan tidak valid"),
  student_ids: z.array(z.string().uuid()).min(1, "Pilih minimal satu siswa untuk dipindahkan"),
});

export type ClassInput = z.infer<typeof classSchema>;
export type TeacherInput = z.infer<typeof teacherSchema>;
export type StudentInput = z.infer<typeof studentSchema>;
export type BulkPromoteInput = z.infer<typeof bulkPromoteSchema>;
