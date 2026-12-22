"use server";

import Papa from "papaparse";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isAttendanceClockOrderValid } from "@/lib/attendance/settings";
import { publicLoginContentSchema } from "@/types/password-recovery";

const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Format jam harus HH:MM.");

const settingsSchema = z
  .object({
    school_name: z.string().trim().min(1).max(150),
    principal_name: z.string().trim().min(1).max(150),
    clock_in_start: timeSchema,
    late_after: timeSchema,
    clock_in_end: timeSchema,
    clock_out_start: timeSchema,
    school_days: z.array(z.number().int().min(1).max(7)).min(1),
    notify_on_check_in: z.boolean(),
    notify_on_check_out: z.boolean(),
    notify_on_absent: z.boolean(),
    template_check_in: z.string().trim().min(1).max(1000),
    template_late: z.string().trim().min(1).max(1000),
    template_check_out: z.string().trim().min(1).max(1000),
    template_absent: z.string().trim().min(1).max(1000),
    template_parent_portal: z
      .string()
      .trim()
      .min(1)
      .max(1000)
      .refine((value) => value.includes("{link}"), {
        message: "Template portal orang tua harus memuat placeholder {link}.",
      }),
  })
  .superRefine((settings, context) => {
    if (!isAttendanceClockOrderValid(settings)) {
      context.addIssue({
        code: "custom",
        path: ["clock_in_start"],
        message:
          "Urutan jam harus masuk < batas terlambat < akhir masuk ≤ mulai pulang.",
      });
    }
    if (new Set(settings.school_days).size !== settings.school_days.length) {
      context.addIssue({
        code: "custom",
        message: "Hari sekolah tidak boleh dipilih lebih dari sekali.",
      });
    }
  });

const holidaySchema = z.object({
  date: z.iso.date(),
  name: z.string().trim().min(1).max(150),
});

export async function savePublicLoginContent(formData: FormData) {
  await requireRole(["admin"]);
  const parsed = publicLoginContentSchema.safeParse({
    system_info: formData.get("system_info"),
    cookie_policy: formData.get("cookie_policy"),
  });
  if (!parsed.success) {
    redirect("/pengaturan?status=public-info-invalid");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("public_login_content")
    .update({
      ...parsed.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) {
    throw new Error(`Gagal menyimpan informasi halaman login: ${error.message}`);
  }

  revalidatePath("/informasi-sistem");
  revalidatePath("/login");
  redirect("/pengaturan?status=public-info-saved");
}

export async function saveAttendanceSettings(formData: FormData) {
  await requireRole(["admin"]);
  const parsed = settingsSchema.safeParse({
    school_name: formData.get("school_name"),
    principal_name: formData.get("principal_name"),
    clock_in_start: formData.get("clock_in_start"),
    late_after: formData.get("late_after"),
    clock_in_end: formData.get("clock_in_end"),
    clock_out_start: formData.get("clock_out_start"),
    school_days: formData.getAll("school_days").map(Number),
    notify_on_check_in: formData.get("notify_on_check_in") === "on",
    notify_on_check_out: formData.get("notify_on_check_out") === "on",
    notify_on_absent: formData.get("notify_on_absent") === "on",
    template_check_in: formData.get("template_check_in"),
    template_late: formData.get("template_late"),
    template_check_out: formData.get("template_check_out"),
    template_absent: formData.get("template_absent"),
    template_parent_portal: formData.get("template_parent_portal"),
  });
  if (!parsed.success) {
    redirect("/pengaturan?status=settings-invalid");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("attendance_settings")
    .upsert(
      { id: true, ...parsed.data, school_days: [...parsed.data.school_days].sort() },
      { onConflict: "id" },
    );
  if (error) {
    throw new Error(`Gagal menyimpan pengaturan: ${error.message}`);
  }

  revalidateAttendancePages();
  redirect("/pengaturan?status=settings-saved");
}

export async function addHoliday(formData: FormData) {
  await requireRole(["admin"]);
  const parsed = holidaySchema.safeParse({
    date: formData.get("date"),
    name: formData.get("name"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Hari libur tidak valid.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("holidays").insert(parsed.data);
  if (error) {
    throw new Error(`Gagal menambahkan hari libur: ${error.message}`);
  }

  revalidateAttendancePages();
  redirect("/pengaturan?status=holiday-saved");
}

export async function deleteHoliday(formData: FormData) {
  await requireRole(["admin"]);
  const date = z.iso.date().parse(formData.get("date"));
  const supabase = await createClient();
  const { error } = await supabase.from("holidays").delete().eq("date", date);
  if (error) {
    throw new Error(`Gagal menghapus hari libur: ${error.message}`);
  }

  revalidateAttendancePages();
  redirect("/pengaturan?status=holiday-deleted");
}

export async function importHolidays(formData: FormData) {
  await requireRole(["admin"]);
  const file = formData.get("holidays_file");
  if (!(file instanceof File) || file.size === 0 || !file.name.endsWith(".csv")) {
    throw new Error("Pilih file CSV dengan kolom date dan name.");
  }
  if (file.size > 900_000) {
    throw new Error("Ukuran file CSV maksimal 900 KB.");
  }

  const parsedCsv = Papa.parse<Record<string, string>>(await file.text(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });
  if (parsedCsv.errors.length > 0) {
    throw new Error(`CSV tidak valid: ${parsedCsv.errors[0].message}`);
  }
  if (parsedCsv.data.length === 0 || parsedCsv.data.length > 1000) {
    throw new Error("CSV harus berisi 1 sampai 1000 hari libur.");
  }
  const holidays = parsedCsv.data.map((row) =>
    holidaySchema.parse({ date: row.date, name: row.name }),
  );
  if (new Set(holidays.map((holiday) => holiday.date)).size !== holidays.length) {
    throw new Error("CSV berisi tanggal hari libur yang duplikat.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("holidays")
    .upsert(holidays, { onConflict: "date" });
  if (error) {
    throw new Error(`Gagal mengimpor hari libur: ${error.message}`);
  }

  revalidateAttendancePages();
  redirect("/pengaturan?status=holidays-imported");
}

function revalidateAttendancePages() {
  revalidatePath("/pengaturan");
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
  revalidatePath("/kelas-saya");
}
