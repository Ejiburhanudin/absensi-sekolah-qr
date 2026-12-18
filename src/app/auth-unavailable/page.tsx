import { redirect } from "next/navigation";
import { AuthRetry } from "@/components/auth-retry";
import { getCurrentUserWithProfile } from "@/lib/auth";

export const metadata = {
  title: "Memulihkan koneksi | Absensi Sekolah QR",
};

export default async function AuthUnavailablePage() {
  const { user, profile, authUnavailable } = await getCurrentUserWithProfile();
  if (!authUnavailable) {
    redirect(user && profile?.active ? "/dashboard" : "/login");
  }

  return <AuthRetry />;
}
