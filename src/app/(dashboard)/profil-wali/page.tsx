import { StudentGuardianContactForm } from "@/components/student-guardian-contact-form";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Kontak Orang Tua/Wali | Portal Siswa",
};

export default async function StudentGuardianContactPage() {
  await requireRole(["siswa"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_student_guardian_contact");

  if (error) {
    throw new Error(`Gagal memuat kontak orang tua/wali: ${error.message}`);
  }
  const contact = data?.[0];
  if (!contact) {
    throw new Error("Data kontak untuk akun siswa aktif tidak ditemukan.");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          PROFIL SISWA
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Kontak Orang Tua/Wali
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kamu hanya dapat mengubah nama dan nomor WhatsApp orang tua/wali.
          Identitas dan data akademik siswa tetap dikelola sekolah.
        </p>
      </header>
      <StudentGuardianContactForm
        parentName={contact.parent_name ?? ""}
        parentPhone={contact.parent_phone ?? ""}
      />
    </div>
  );
}
