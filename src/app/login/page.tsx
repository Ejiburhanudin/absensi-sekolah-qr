import { QrCode } from "lucide-react";
import { LoginForm } from "@/components/login-form";

export const metadata = {
  title: "Masuk | Absensi Sekolah QR SMPN 23 DEPOK",
  description: "Halaman masuk sistem absensi sekolah berbasis QR code",
};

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
  forgotPasswordHref: "#lupa-sandi",
  forgotPasswordText: "Lupa kata sandi?",
  footerText: "Informasi sistem & kebijakan cookie",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-gradient-to-b from-[#b9bec4] via-[#d5d9de] to-[#cfd3d8] px-4 py-8">
      {/* Kartu Login Putih Vertikal di Tengah */}
      <div className="w-full max-w-[460px] bg-white px-7 py-10 shadow-[0_12px_32px_rgba(0,0,0,0.14)] sm:px-12 sm:py-12">
        {/* Bagian Logo & Identitas Sekolah */}
        <div className="flex flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
            {BRAND_CONFIG.logoUrl ? (
              <img
                src={BRAND_CONFIG.logoUrl}
                alt={BRAND_CONFIG.logoAlt}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#0b4f8a] text-white">
                <QrCode className="h-9 w-9" />
              </div>
            )}
          </div>

          <div className="text-center leading-tight sm:text-left">
            <p className="text-lg font-medium tracking-wide text-[#249647] sm:text-[21px]">
              {BRAND_CONFIG.brandLine1}
            </p>
            <p className="mt-0.5 text-xl font-extrabold tracking-tight text-[#0d4a8a] sm:text-2xl">
              {BRAND_CONFIG.brandLine2}
            </p>
          </div>
        </div>

        {/* Form Login Utama */}
        <div className="mt-9">
          <LoginForm />
        </div>

        {/* Link Lupa Sandi */}
        <div className="mt-4 text-center">
          <a
            href={BRAND_CONFIG.forgotPasswordHref}
            className="text-xs font-medium text-[#d4881c] transition-colors hover:text-[#b06d0e] hover:underline"
          >
            {BRAND_CONFIG.forgotPasswordText}
          </a>
        </div>

        {/* Pemisah & Footer Bawah */}
        <div className="mt-7 border-t border-zinc-200 pt-5 text-center">
          <p className="text-xs font-medium text-[#d4881c]">
            {BRAND_CONFIG.footerText}
          </p>
        </div>
      </div>
    </main>
  );
}