import Link from "next/link";
import { ProfilePhotoUploader } from "@/components/profile-photo-uploader";
import { StudentProfilePhoto } from "@/components/student-profile-photo";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Profil Saya | Absensi Sekolah QR",
};

export default async function StudentProfilePage() {
  const { user, profile } = await requireRole([
    "siswa",
    "guru",
    "wali_kelas",
  ]);
  if (profile.role !== "siswa") {
    const roleLabel =
      profile.role === "wali_kelas" ? "Wali Kelas" : "Guru Pengajar";

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-sm font-semibold tracking-wide text-blue-700">
            PORTAL GURU
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Profil Saya
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Informasi akun dan foto profil guru.
          </p>
        </header>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                {profile.full_name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{roleLabel}</p>

              <dl className="mt-7 grid gap-4 border-t border-border pt-5">
                <div className="rounded-xl bg-muted/50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Nama lengkap
                  </dt>
                  <dd className="mt-1.5 text-base font-semibold text-foreground">
                    {profile.full_name}
                  </dd>
                </div>
                <div className="rounded-xl bg-muted/50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Email akun
                  </dt>
                  <dd className="mt-1.5 break-all text-base font-semibold text-foreground">
                    {user.email || "Email tidak tersedia"}
                  </dd>
                </div>
                <div className="rounded-xl bg-muted/50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Peran
                  </dt>
                  <dd className="mt-1.5 text-base font-semibold text-foreground">
                    {roleLabel}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 sm:p-5">
              <ProfilePhotoUploader
                ownerId={user.id}
                endpoint="/api/profile/photo"
                fullName={profile.full_name}
                helperText="Foto tersimpan permanen dan tampil pada profil, sidebar, serta header akun."
              />
            </div>
          </div>

          <p className="mt-5 text-xs leading-5 text-muted-foreground">
            Nama, email, dan peran akun dikelola administrator. Hubungi
            administrator jika ada data yang perlu diperbaiki.
          </p>
        </section>
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_student_portal_profile");

  if (error) {
    throw new Error(`Gagal memuat profil siswa: ${error.message}`);
  }

  const student = data?.[0];
  if (!student) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
        <h1 className="text-xl font-bold">Akun belum terhubung</h1>
        <p className="mt-2 text-sm leading-6">
          Data akun ini belum terhubung ke siswa aktif. Hubungi administrator
          sekolah untuk mendapatkan bantuan.
        </p>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          PORTAL SISWA
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Profil Saya
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Informasi identitas siswa yang terhubung dengan akunmu.
        </p>
      </header>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-foreground sm:text-2xl">
              {student.full_name}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Siswa aktif · Kelas {student.class_name}
            </p>

            <dl className="mt-7 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
              <div className="rounded-xl bg-muted/50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Nomor Induk Siswa
                </dt>
                <dd className="mt-1.5 text-base font-semibold text-foreground">
                  {student.nis}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Kelas
                </dt>
                <dd className="mt-1.5 text-base font-semibold text-foreground">
                  {student.class_name}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl bg-muted/30 p-4 sm:p-5">
            <StudentProfilePhoto
              studentId={student.student_id}
              fullName={student.full_name}
            />
          </div>
        </div>

        <p className="mt-5 text-xs leading-5 text-muted-foreground">
          Nama, NIS, dan kelas dikelola oleh sekolah. Hubungi administrator jika
          ada data yang perlu diperbaiki.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-foreground">Pengaturan akun</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Link
            href="/profil-wali"
            className="rounded-xl border border-border bg-card p-4 transition hover:border-primary/40 hover:bg-muted/40"
          >
            <span className="font-semibold text-foreground">
              Kontak Orang Tua/Wali
            </span>
            <p className="mt-1 text-sm text-muted-foreground">
              Perbarui nama dan nomor WhatsApp orang tua/wali.
            </p>
          </Link>
          <Link
            href="/ubah-sandi"
            className="rounded-xl border border-border bg-card p-4 transition hover:border-primary/40 hover:bg-muted/40"
          >
            <span className="font-semibold text-foreground">
              Ubah Kata Sandi
            </span>
            <p className="mt-1 text-sm text-muted-foreground">
              Ganti kata sandi untuk menjaga keamanan akun.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
