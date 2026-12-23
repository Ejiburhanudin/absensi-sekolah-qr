"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { verifyCaptcha } from "@/lib/captcha";
import {
  checkRateLimitByKey,
  getClientAddress,
} from "@/lib/security/rate-limit";
import { studentLoginEmail } from "@/lib/students/login";
import { loginSchema } from "@/types/auth";

export interface ActionResult {
  success: boolean;
  error?: string;
}

export async function loginAction(
  prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const requestHeaders = await headers();
  const rateLimit = checkRateLimitByKey(
    `login-ip:${getClientAddress(requestHeaders)}`,
    { limit: 20, windowMs: 15 * 60 * 1000 },
  );
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${rateLimit.retryAfterSeconds} detik.`,
    };
  }

  // Captcha diperiksa sebelum email/kata sandi dikirim ke Supabase
  if (!(await verifyCaptcha(formData.get("captcha")))) {
    return {
      success: false,
      error: "Kode captcha salah atau kedaluwarsa. Masukkan kode yang baru.",
    };
  }

  const rawData = {
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  };

  const parsed = loginSchema.safeParse(rawData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Input tidak valid",
    };
  }

  const supabase = await createClient();
  const identifier = parsed.data.identifier;

  const { data, error } = await supabase.auth.signInWithPassword({
    email: identifier.includes("@") ? identifier : studentLoginEmail(identifier),
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return {
      success: false,
      error: "Email/NIS atau kata sandi salah. Silakan coba lagi.",
    };
  }

  // Cek profil dan status aktif
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profileData) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Could not clear session after login profile check", {
        code: signOutError.code,
      });
    }

    if (profileError) {
      console.error("Login profile lookup failed", { code: profileError.code });
      return {
        success: false,
        error:
          "Akun berhasil diverifikasi, tetapi profil aplikasi tidak dapat diperiksa. Coba lagi atau hubungi administrator.",
      };
    }

    return {
      success: false,
      error:
        "Akun berhasil diverifikasi, tetapi profil pengguna belum dibuat di aplikasi. Hubungi administrator sekolah.",
    };
  }

  if (!profileData.active) {
    await supabase.auth.signOut();
    return {
      success: false,
      error: "Akun Anda telah dinonaktifkan. Hubungi administrator.",
    };
  }

  redirect("/dashboard");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}