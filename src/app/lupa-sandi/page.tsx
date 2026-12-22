import { PasswordResetRequestForm } from "@/components/password-reset-request-form";

export const metadata = {
  title: "Lupa Kata Sandi | Absensi Sekolah QR",
};

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        <header>
          <h1 className="text-2xl font-bold text-slate-900">Lupa kata sandi</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Masukkan email akun staf. Jika akun ditemukan, kami akan mengirim
            tautan untuk membuat kata sandi baru.
          </p>
        </header>
        <PasswordResetRequestForm />
      </section>
    </main>
  );
}
