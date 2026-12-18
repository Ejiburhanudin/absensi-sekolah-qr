import { z } from "zod";

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Masukkan email atau NIS")
    .max(254, "Email atau NIS terlalu panjang")
    .refine(
      (value) =>
        value.includes("@")
          ? z.email().safeParse(value).success
          : value.length <= 64,
      "Format email atau NIS tidak valid",
    ),
  password: z
    .string()
    .min(6, "Kata sandi minimal 6 karakter")
    .max(1024, "Kata sandi terlalu panjang"),
});

export type LoginInput = z.infer<typeof loginSchema>;
