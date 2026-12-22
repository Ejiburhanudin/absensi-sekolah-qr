"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  checkRateLimitByKey,
  getClientAddress,
} from "@/lib/security/rate-limit";
import {
  passwordRecoverySchema,
  passwordResetRequestSchema,
  type PasswordRecoveryActionState,
} from "@/types/password-recovery";

export async function requestPasswordResetAction(
  _previousState: PasswordRecoveryActionState,
  formData: FormData,
): Promise<PasswordRecoveryActionState> {
  const parsed = passwordResetRequestSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Alamat email tidak valid.",
    };
  }

  const requestHeaders = await headers();
  const rateLimit = checkRateLimitByKey(
    `password-reset:${getClientAddress(requestHeaders)}`,
    { limit: 5, windowMs: 60 * 60 * 1000 },
  );
  if (!rateLimit.allowed) {
    return {
      error: `Terlalu banyak permintaan. Coba lagi dalam ${rateLimit.retryAfterSeconds} detik.`,
    };
  }

  const appBaseUrl = process.env.APP_BASE_URL;
  if (!appBaseUrl) {
    console.error("APP_BASE_URL is required for password reset links.");
    return {
      error: "Layanan reset belum dikonfigurasi. Hubungi administrator.",
    };
  }

  let redirectTo: string;
  try {
    const baseUrl = new URL(appBaseUrl);
    if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
      throw new Error("Unsupported application URL protocol.");
    }
    redirectTo = new URL("/reset-sandi", baseUrl).toString();
  } catch {
    console.error("APP_BASE_URL is invalid for password reset links.");
    return {
      error: "Layanan reset belum dikonfigurasi. Hubungi administrator.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    { redirectTo },
  );
  if (error) {
    console.error("Could not request password reset email", {
      code: error.code,
    });
    return {
      error:
        "Permintaan reset belum dapat diproses. Pastikan email staf benar atau hubungi administrator.",
    };
  }

  return {
    success: true,
  };
}

export async function completePasswordResetAction(
  _previousState: PasswordRecoveryActionState,
  formData: FormData,
): Promise<PasswordRecoveryActionState> {
  const parsed = passwordRecoverySchema.safeParse({
    code: formData.get("code"),
    password: formData.get("password"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Data kata sandi tidak valid.",
    };
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(
    parsed.data.code,
  );
  if (exchangeError) {
    return {
      error:
        "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan reset baru.",
    };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    console.error("Could not verify user during password recovery", {
      code: userError?.code,
    });
    return {
      error: "Sesi reset tidak dapat diverifikasi. Minta tautan reset baru.",
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not verify profile during password recovery", {
      code: profileError.code,
    });
    return { error: "Profil akun tidak dapat diverifikasi. Hubungi admin." };
  }
  if (
    !profile ||
    !profile.active ||
    !["admin", "guru", "wali_kelas"].includes(profile.role)
  ) {
    await supabase.auth.signOut();
    return {
      error:
        "Reset email hanya tersedia untuk akun staf aktif. Siswa dapat meminta reset kepada administrator.",
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (updateError) {
    console.error("Could not update password during recovery", {
      code: updateError.code,
    });
    return {
      error: "Kata sandi gagal diperbarui. Silakan coba tautan reset lagi.",
    };
  }

  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) {
    console.error("Could not clear password recovery session", {
      code: signOutError.code,
    });
  }
  revalidatePath("/login");
  return { success: true };
}
