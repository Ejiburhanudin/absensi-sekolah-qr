import { z } from "zod";

const optionalDateSchema = z
  .union([z.iso.date(), z.literal("")])
  .optional()
  .transform((value) => value || undefined);

export const studentAttendanceFilterSchema = z
  .object({
    from: optionalDateSchema,
    to: optionalDateSchema,
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ["to"],
    message: "Tanggal akhir harus sama dengan atau setelah tanggal awal.",
  });
