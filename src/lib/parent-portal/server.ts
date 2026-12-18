import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createParentAccessToken,
  hashParentAccessToken,
} from "@/lib/parent-portal/core";

export interface CreatedParentAccessLink {
  token: string;
  url: string;
  expiresAt: string;
}

function getApplicationOrigin(): string {
  const configuredUrl = process.env.APP_BASE_URL;
  if (!configuredUrl) {
    throw new Error("APP_BASE_URL wajib dikonfigurasi untuk membuat tautan.");
  }

  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error("APP_BASE_URL bukan URL yang valid.");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (process.env.NODE_ENV === "production" && url.protocol !== "https:")
  ) {
    throw new Error("APP_BASE_URL harus berupa origin HTTPS yang valid.");
  }

  return url.origin;
}

async function getExpiryForStudent(
  studentId: string,
): Promise<{ supabase: ReturnType<typeof createAdminClient>; expiresAt: string }> {
  const supabase = createAdminClient();
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("class_id, active")
    .eq("id", studentId)
    .maybeSingle();
  if (studentError) throw studentError;
  if (!student?.active) throw new Error("Siswa tidak ditemukan atau nonaktif.");

  const { data: classRow, error: classError } = await supabase
    .from("classes")
    .select("academic_year_id")
    .eq("id", student.class_id)
    .maybeSingle();
  if (classError) throw classError;
  if (!classRow) throw new Error("Tahun ajaran kelas tidak ditemukan.");

  const { data: year, error: yearError } = await supabase
    .from("academic_years")
    .select("end_date")
    .eq("id", classRow.academic_year_id)
    .maybeSingle();
  if (yearError) throw yearError;
  if (!year) throw new Error("Tahun ajaran kelas tidak ditemukan.");

  const expiresAt = new Date(`${year.end_date}T23:59:59.999+07:00`);
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
    throw new Error("Tahun ajaran siswa sudah berakhir.");
  }

  return { supabase, expiresAt: expiresAt.toISOString() };
}

export async function createParentAccessLink(
  studentId: string,
  revokeExisting = false,
): Promise<CreatedParentAccessLink> {
  const origin = getApplicationOrigin();
  const { supabase, expiresAt } = await getExpiryForStudent(studentId);

  if (revokeExisting) {
    const { error: revokeError } = await supabase
      .from("parent_access_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("student_id", studentId)
      .is("revoked_at", null);
    if (revokeError) throw revokeError;
  }

  const token = createParentAccessToken();
  const { error: insertError } = await supabase
    .from("parent_access_tokens")
    .insert({
      student_id: studentId,
      token_hash: hashParentAccessToken(token),
      expires_at: expiresAt,
    });
  if (insertError) throw insertError;

  const url = `${origin}/p/${token}`;
  return { token, url, expiresAt };
}
