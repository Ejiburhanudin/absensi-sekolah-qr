import { PasswordRecoveryForm } from "@/components/password-recovery-form";

export const metadata = {
  title: "Buat Kata Sandi Baru | Absensi Sekolah QR",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        <header>
          <h1 className="text-2xl font-bold text-slate-900">
            Buat kata sandi baru
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Tautan reset hanya dapat digunakan sekali dan memiliki masa berlaku.
          </p>
        </header>
        {code ? (
          <PasswordRecoveryForm code={code} />
        ) : (
          <div className="space-y-4">
            <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              Tautan reset tidak lengkap atau sudah kedaluwarsa. Minta tautan
              reset baru.
            </p>
            <a
              className="block text-center text-sm font-medium text-blue-700 hover:underline"
              href="/lupa-sandi"
            >
              Minta tautan reset baru
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
