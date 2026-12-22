import { CalendarDays, Trash2 } from "lucide-react";
import { DEFAULT_NOTIFICATION_TEMPLATES } from "@/lib/wa/templates";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  addHoliday,
  deleteHoliday,
  importHolidays,
  savePublicLoginContent,
  saveAttendanceSettings,
} from "./actions";
import { DEFAULT_PUBLIC_LOGIN_CONTENT } from "@/types/password-recovery";

export const metadata = {
  title: "Pengaturan | Absensi Sekolah QR",
};

const weekdays = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
  { value: 7, label: "Minggu" },
];

const statusMessages: Record<string, string> = {
  "settings-saved": "Pengaturan sekolah berhasil disimpan.",
  "public-info-saved": "Informasi login dan kebijakan cookie berhasil diperbarui.",
  "holiday-saved": "Hari libur berhasil ditambahkan.",
  "holiday-deleted": "Hari libur berhasil dihapus.",
  "holidays-imported": "Daftar hari libur berhasil diimpor.",
};
const settingsErrorMessages: Record<string, string> = {
  "settings-invalid":
    "Pengaturan belum disimpan. Gunakan format jam 24 jam HH:MM (00:00–23:59) dan urutkan: mulai masuk < batas tepat waktu < akhir jam masuk ≤ mulai jam pulang. Periksa juga isian lainnya.",
  "public-info-invalid":
    "Informasi sistem dan kebijakan cookie wajib diisi dan maksimal 10.000 karakter per bagian.",
};

export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireRole(["admin"]);
  const [supabase, params] = await Promise.all([createClient(), searchParams]);
  const [
    { data: settingsData, error: settingsError },
    { data: holidays, error: holidaysError },
    { data: publicContent, error: publicContentError },
  ] = await Promise.all([
    supabase.from("attendance_settings").select("*").eq("id", true).maybeSingle(),
    supabase.from("holidays").select("date, name").order("date", { ascending: false }).limit(200),
    supabase
      .from("public_login_content")
      .select("system_info, cookie_policy")
      .eq("id", true)
      .maybeSingle(),
  ]);
  if (settingsError) {
    throw new Error(`Gagal membaca pengaturan sekolah: ${settingsError.message}`);
  }
  if (holidaysError) {
    throw new Error(`Gagal membaca daftar hari libur: ${holidaysError.message}`);
  }
  if (publicContentError) {
    throw new Error(
      `Gagal membaca informasi halaman login: ${publicContentError.message}`,
    );
  }
  const loginContent = publicContent ?? DEFAULT_PUBLIC_LOGIN_CONTENT;

  const settings = settingsData ?? {
    school_name: "SMP NEGERI 1 INDONESIA",
    principal_name: "",
    clock_in_start: "06:30",
    late_after: "07:00",
    clock_in_end: "09:00",
    clock_out_start: "14:00",
    school_days: [1, 2, 3, 4, 5],
    notify_on_check_in: true,
    notify_on_check_out: false,
    notify_on_absent: true,
    ...DEFAULT_NOTIFICATION_TEMPLATES,
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          KONFIGURASI SEKOLAH
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Pengaturan
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Atur identitas sekolah, jam absensi, notifikasi, dan kalender libur.
        </p>
      </header>

      {params.status && statusMessages[params.status] && (
        <p
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800"
          role="status"
        >
          {statusMessages[params.status]}
        </p>
      )}
      {params.status && settingsErrorMessages[params.status] && (
        <p
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800"
          role="alert"
        >
          {settingsErrorMessages[params.status]}
        </p>
      )}

      <form
        action={saveAttendanceSettings}
        className="space-y-6 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6"
      >
        <section className="space-y-4">
          <SectionHeading
            title="Identitas sekolah"
            description="Nama ini ditampilkan pada laporan dan dokumen ekspor."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nama sekolah"
              name="school_name"
              value={settings.school_name}
            />
            <TextField
              label="Nama kepala sekolah"
              name="principal_name"
              value={settings.principal_name}
            />
          </div>
        </section>

        <section className="space-y-4 border-t border-border pt-5">
          <SectionHeading
            title="Jadwal absensi"
            description="Waktu WIB. Bisa diisi pada jam berapa pun dalam format 24 jam, dari 00:00 sampai 23:59."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <TimeField label="Mulai masuk" name="clock_in_start" value={settings.clock_in_start} />
            <TimeField label="Batas tepat waktu" name="late_after" value={settings.late_after} />
            <TimeField label="Akhir jam masuk" name="clock_in_end" value={settings.clock_in_end} />
            <TimeField label="Mulai jam pulang" name="clock_out_start" value={settings.clock_out_start} />
          </div>
          <p className="text-xs text-muted-foreground">
            Agar aturan absensi tetap benar, atur secara berurutan: mulai masuk,
            batas tepat waktu, akhir jam masuk, lalu mulai jam pulang.
          </p>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-foreground">
              Hari sekolah
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {weekdays.map((day) => (
                <label
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground"
                  key={day.value}
                >
                  <input
                    className="h-4 w-4 accent-blue-700"
                    defaultChecked={settings.school_days.includes(day.value)}
                    name="school_days"
                    type="checkbox"
                    value={day.value}
                  />
                  {day.label}
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="space-y-4 border-t border-border pt-5">
          <SectionHeading
            title="Notifikasi WhatsApp"
            description="Toggle hanya mengatur antrean notifikasi; pengiriman diproses oleh job antrean."
          />
          <div className="grid gap-2 sm:grid-cols-3">
            <ToggleField
              checked={settings.notify_on_check_in}
              label="Notifikasi masuk"
              name="notify_on_check_in"
            />
            <ToggleField
              checked={settings.notify_on_check_out}
              label="Notifikasi pulang"
              name="notify_on_check_out"
            />
            <ToggleField
              checked={settings.notify_on_absent}
              label="Notifikasi alpa"
              name="notify_on_absent"
            />
          </div>
          <div className="space-y-4">
            <TemplateField
              description="Dikirim ketika check-in tepat waktu."
              label="Template masuk"
              name="template_check_in"
              value={settings.template_check_in}
            />
            <TemplateField
              description="Dikirim ketika check-in melewati batas waktu."
              label="Template terlambat"
              name="template_late"
              value={settings.template_late}
            />
            <TemplateField
              description="Dikirim ketika siswa melakukan check-out."
              label="Template pulang"
              name="template_check_out"
              value={settings.template_check_out}
            />
            <TemplateField
              description="Dikirim oleh job alpa setelah jam masuk berakhir."
              label="Template alpa"
              name="template_absent"
              value={settings.template_absent}
            />
            <TemplateField
              description="Tautan token dibuat saat cron mengirim pesan; antrean tidak menyimpan token."
              label="Template tautan portal orang tua"
              name="template_parent_portal"
              value={settings.template_parent_portal}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Placeholder: {"{nama_ortu}"}, {"{nama_siswa}"}, {"{kelas}"},{" "}
            {"{jam}"}, {"{link}"}.
          </p>
        </section>

        <button
          className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background hover:opacity-90 sm:w-auto"
          type="submit"
        >
          Simpan pengaturan
        </button>
      </form>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <SectionHeading
          title="Informasi sistem & kebijakan cookie"
          description="Teks ini tampil pada halaman publik dan diperbarui langsung untuk pengunjung yang sedang membuka halaman informasi."
        />
        <form action={savePublicLoginContent} className="space-y-4">
          <TextAreaField
            label="Informasi sistem"
            name="system_info"
            value={loginContent.system_info}
          />
          <TextAreaField
            label="Kebijakan cookie"
            name="cookie_policy"
            value={loginContent.cookie_policy}
          />
          <button
            className="inline-flex h-11 items-center justify-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background hover:opacity-90"
            type="submit"
          >
            Simpan informasi publik
          </button>
        </form>
      </section>

      <section className="space-y-5 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <CalendarDays className="h-5 w-5" />
          </span>
          <SectionHeading
            title="Hari libur"
            description="Tanggal ini dikecualikan dari absensi dan perhitungan hari sekolah."
          />
        </div>

        <form action={addHoliday} className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-muted-foreground">TANGGAL</span>
            <input
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
              name="date"
              required
              type="date"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-semibold text-muted-foreground">NAMA HARI LIBUR</span>
            <input
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
              maxLength={150}
              name="name"
              placeholder="Contoh: Hari Kemerdekaan"
              required
            />
          </label>
          <button className="h-11 self-end rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted" type="submit">
            Tambah hari libur
          </button>
        </form>

        <form action={importHolidays} className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1 space-y-1.5">
            <span className="block text-sm font-semibold text-foreground">Impor CSV</span>
            <span className="block text-xs text-muted-foreground">
              Header wajib: <code>date,name</code>; contoh tanggal <code>2026-12-25</code>.
            </span>
            <input
              accept=".csv,text/csv"
              className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-semibold file:text-foreground"
              name="holidays_file"
              required
              type="file"
            />
          </label>
          <button className="h-11 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted" type="submit">
            Impor hari libur
          </button>
        </form>

        <div className="overflow-hidden rounded-xl border border-border">
          <div className="border-b border-border bg-muted/40 px-4 py-3 text-sm font-semibold text-foreground">
            Daftar hari libur tersimpan
          </div>
          {!holidays || holidays.length === 0 ? (
            <p className="p-5 text-center text-sm text-muted-foreground">
              Belum ada hari libur yang tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {holidays.map((holiday) => (
                <li
                  className="flex items-center justify-between gap-3 px-4 py-3"
                  key={holiday.date}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{holiday.name}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {new Date(`${holiday.date}T12:00:00+07:00`).toLocaleDateString(
                        "id-ID",
                        { timeZone: "Asia/Jakarta", dateStyle: "long" },
                      )}
                    </p>
                  </div>
                  <form action={deleteHoliday}>
                    <input name="date" type="hidden" value={holiday.date} />
                    <button
                      aria-label={`Hapus hari libur ${holiday.name}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-rose-700 hover:bg-rose-50"
                      type="submit"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function TextField({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: string;
}) {
  return (
    <label className="space-y-1.5">
      <span className="block text-sm font-semibold text-foreground">{label}</span>
      <input
        className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
        maxLength={150}
        name={name}
        required
        defaultValue={value}
      />
    </label>
  );
}

function TimeField({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: string;
}) {
  return (
    <label className="space-y-1.5">
      <span className="block text-sm font-semibold text-foreground">{label}</span>
      <input
        className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
        defaultValue={value.slice(0, 5)}
        inputMode="text"
        maxLength={5}
        name={name}
        pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
        placeholder="13:00"
        required
        title="Masukkan waktu 24 jam dengan format HH:MM, misalnya 13:00."
        type="text"
      />
    </label>
  );
}

function TextAreaField({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-foreground">{label}</span>
      <textarea
        className="min-h-36 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
        maxLength={10000}
        name={name}
        required
        defaultValue={value}
      />
      <span className="block text-xs text-muted-foreground">
        Maksimal 10.000 karakter.
      </span>
    </label>
  );
}

function ToggleField({
  checked,
  label,
  name,
}: {
  checked: boolean;
  label: string;
  name: string;
}) {
  return (
    <label className="flex items-center gap-3 rounded-xl border border-border px-3 py-3 text-sm font-medium text-foreground">
      <input
        className="h-4 w-4 accent-blue-700"
        defaultChecked={checked}
        name={name}
        type="checkbox"
      />
      {label}
    </label>
  );
}

function TemplateField({
  description,
  label,
  name,
  value,
}: {
  description: string;
  label: string;
  name:
    | "template_check_in"
    | "template_late"
    | "template_check_out"
    | "template_absent"
    | "template_parent_portal";
  value: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-foreground">{label}</span>
      <span className="block text-xs text-muted-foreground">{description}</span>
      <textarea
        className="min-h-24 w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none focus:ring-2 focus:ring-ring/40"
        maxLength={1000}
        name={name}
        required
        defaultValue={value}
      />
    </label>
  );
}
