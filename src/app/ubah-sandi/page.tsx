import { requireRole } from "@/lib/auth";
import { StudentPasswordForm } from "@/components/student-password-form";

export const metadata = { title: "Ubah Kata Sandi | Absensi Sekolah QR" };

export default async function ChangeStudentPasswordPage() {
  const { profile, user } = await requireRole(["siswa"]);
  const mustChangePassword =
    user.user_metadata?.must_change_password === true;

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-primary">Akun siswa</p>
        <h1 className="mt-2 text-2xl font-bold text-foreground">
          {mustChangePassword
            ? "Ganti kata sandi sementara"
            : "Ubah kata sandi"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Halo {profile.full_name}.{" "}
          {mustChangePassword
            ? "Demi keamanan, buat kata sandi baru sebelum menggunakan portal siswa."
            : "Gunakan kata sandi pribadi yang kuat dan jangan membagikannya kepada orang lain."}
        </p>
        <StudentPasswordForm />
      </section>
    </main>
  );
}
