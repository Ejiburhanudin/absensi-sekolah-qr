import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PUBLIC_LOGIN_CONTENT } from "@/types/password-recovery";
import type { PublicLoginContent } from "@/types/password-recovery";
import { LivePublicLoginContent } from "@/components/live-public-login-content";

export const metadata = {
  title: "Informasi Sistem & Kebijakan Cookie | Absensi Sekolah QR",
};

export default async function PublicSystemInformationPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("public_login_content")
    .select("system_info, cookie_policy, updated_at")
    .eq("id", true)
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal memuat informasi sistem: ${error.message}`);
  }

  const content: PublicLoginContent = data ?? DEFAULT_PUBLIC_LOGIN_CONTENT;
  return <LivePublicLoginContent initialContent={content} />;
}
