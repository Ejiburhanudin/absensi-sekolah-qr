import { z } from "zod";

export const studentCardPhotoSchema = z
  .string()
  .max(120_000, "Ukuran foto terlalu besar.")
  .regex(
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/,
    "Foto harus berupa JPEG yang valid.",
  )
  .refine(
    (value) => value.startsWith("data:image/jpeg;base64,/9j/"),
    "Foto harus memiliki signature JPEG yang valid.",
  );

export const cardPrintInputSchema = z
  .object({
    classId: z.uuid().optional(),
    studentIds: z.array(z.uuid()).min(1).max(500).optional(),
    photos: z.record(z.uuid(), studentCardPhotoSchema).default({}),
  })
  .refine((value) => !(value.classId && value.studentIds), {
    message: "Pilih kelas atau daftar siswa, jangan keduanya.",
  });

export type CardPrintInput = z.infer<typeof cardPrintInputSchema>;
