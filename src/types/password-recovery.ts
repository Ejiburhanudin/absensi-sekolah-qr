import { z } from "zod";

export const passwordResetRequestSchema = z.object({
  email: z.email("Masukkan alamat email yang valid.").max(254).trim(),
});

export const passwordRecoverySchema = z
  .object({
    code: z.string().min(1, "Tautan reset tidak valid atau sudah kedaluwarsa."),
    password: z
      .string()
      .min(10, "Kata sandi baru minimal 10 karakter.")
      .max(72, "Kata sandi baru maksimal 72 karakter."),
    confirmation: z.string(),
  })
  .refine((value) => value.password === value.confirmation, {
    path: ["confirmation"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

export const publicLoginContentSchema = z.object({
  system_info: z
    .string()
    .trim()
    .min(1, "Informasi sistem wajib diisi.")
    .max(10000, "Informasi sistem maksimal 10.000 karakter."),
  cookie_policy: z
    .string()
    .trim()
    .min(1, "Kebijakan cookie wajib diisi.")
    .max(10000, "Kebijakan cookie maksimal 10.000 karakter."),
});

export type PasswordRecoveryActionState = {
  error?: string;
  success?: boolean;
} | null;

export interface PublicLoginContent {
  system_info: string;
  cookie_policy: string;
  updated_at: string;
}

export const DEFAULT_PUBLIC_LOGIN_CONTENT: PublicLoginContent = {
  system_info:
    "Sistem Absensi Sekolah QR digunakan untuk pencatatan kehadiran dan layanan informasi sekolah. Data dan waktu absensi dikelola sesuai zona waktu Asia/Jakarta.",
  cookie_policy:
    "Situs ini menggunakan cookie yang diperlukan untuk menjaga sesi login dan keamanan akun. Cookie autentikasi diperlukan agar pengguna tetap masuk saat berpindah halaman. Menghapus cookie browser akan mengakhiri sesi login.",
  updated_at: "",
};
