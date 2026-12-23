import { QrCode } from "lucide-react";
import { LoginAnnouncementCarousel } from "@/components/login-announcement-carousel";
import { LoginForm } from "@/components/login-form";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = {
  title: "Masuk | Absensi Sekolah QR SMPN 23 DEPOK",
  description: "Halaman masuk sistem absensi sekolah berbasis QR code",
};

export const dynamic = "force-dynamic";

/**
 * =========================================================================
 * PENGATURAN LOGO & TEKS MANUAL (Silakan edit bagian ini sesuai kebutuhan)
 * =========================================================================
 * Taruh file logo di folder `public/`, lalu isi path-nya di bawah ini.
 * Contoh: "/logo-smpn23.png" atau "/logo-smpn23.jpg"
 * Kosongkan ("") jika ingin memakai ikon QR bawaan.
 */
const BRAND_CONFIG = {
  logoUrl: "/logo-smpn23.jpg",
  logoAlt: "Logo SMPN 23 Depok",
  brandLine1: "SMP NEGERI 23",
  brandLine2: "DEPOK",
  forgotPasswordHref: "/lupa-sandi",
  forgotPasswordText: "Lupa kata sandi?",
  footerHref: "/informasi-sistem",
  footerText: "Informasi sistem & kebijakan cookie",
};

export default async function LoginPage() {
  const { data: announcements, error } = await createAdminClient()
    .from("school_announcements")
    .select("id, title, body, created_at")
    .eq("kind", "announcement")
    .eq("published", true)
    .is("target_class_id", null)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    throw new Error(`Gagal memuat pengumuman login: ${error.message}`);
  }

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-gradient-to-b from-[#b9bec4] via-[#d5d9de] to-[#cfd3d8] px-3 py-4 sm:px-4 sm:py-8">
      <div className="grid w-full min-w-0 max-w-[94rem] grid-cols-1 gap-6 rounded-2xl bg-white p-4 shadow-[0_12px_32px_rgba(0,0,0,0.14)] sm:p-8 lg:min-h-[min(54rem,calc(100vh-4rem))] lg:grid-cols-2 lg:items-stretch lg:gap-12">
        <section className="mx-auto w-full min-w-0 max-w-[460px] py-2 sm:py-8 lg:flex lg:max-w-[600px] lg:flex-col lg:justify-center">
          <div className="flex flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-5">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
              {BRAND_CONFIG.logoUrl ? (
                <img
                  src={BRAND_CONFIG.logoUrl}
                  alt={BRAND_CONFIG.logoAlt}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-[#0b4f8a] text-white">
                  <QrCode className="h-11 w-11" />
                </div>
              )}
            </div>

            <div className="text-center leading-tight sm:text-left">
              <p className="text-2xl font-medium tracking-wide text-[#249647] sm:text-[28px]">
                {BRAND_CONFIG.brandLine1}
              </p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-[#0d4a8a] sm:text-4xl">
                {BRAND_CONFIG.brandLine2}
              </p>
            </div>
          </div>

          {/* memperbesar label, input, dan tombol di dalam LoginForm */}
          <div className="mt-6 sm:mt-9 [&_button]:text-base [&_input]:text-base [&_label]:text-base">
            <LoginForm />
          </div>

          <div className="mt-4 text-center">
            <a
              href={BRAND_CONFIG.forgotPasswordHref}
              className="text-base font-medium text-[#d4881c] transition-colors hover:text-[#b06d0e] hover:underline"
            >
              {BRAND_CONFIG.forgotPasswordText}
            </a>
          </div>

          <div className="mt-7 border-t border-zinc-200 pt-5 text-center">
            <a
              href={BRAND_CONFIG.footerHref}
              className="text-sm font-medium text-[#d4881c] hover:underline"
            >
              {BRAND_CONFIG.footerText}
            </a>
          </div>
        </section>

        <LoginAnnouncementCarousel announcements={announcements ?? []} />
      </div>
    </main>
  );
}