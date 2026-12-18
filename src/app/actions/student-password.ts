"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const passwordSchema = z
  .object({
    password: z.string().min(10, "Kata sandi baru minimal 10 karakter").max(72),
    confirmation: z.string(),
  })
  .refine((value) => value.password === value.confirmation, {
    path: ["confirmation"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

export type PasswordActionState = { error?: string; success?: boolean } | null;

export async function updateStudentPasswordAction(
  _previousState: PasswordActionState,
  formData: FormData,
): Promise<PasswordActionState> {
  await requireRole(["siswa"]);
  const parsed = passwordSchema.safeParse({
    password: formData.get("password"),
    confirmation: formData.get("confirmation"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Kata sandi tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: { must_change_password: false },
  });

  if (error) {
    console.error("Could not update student password", { code: error.code });
    return { error: "Gagal memperbarui kata sandi. Silakan coba lagi." };
  }

  return { success: true };
}
