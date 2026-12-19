import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signPayload } from "@/lib/qr/server";
import { isOwnStudentQrRequest } from "@/lib/qr/student-access";

export const runtime = "nodejs";

interface RouteParams {
  params: Promise<{
    studentId: string;
  }>;
}

const paramsSchema = z.object({ studentId: z.uuid() });
const formatSchema = z.enum(["png", "svg"]);

export async function GET(request: NextRequest, { params }: RouteParams) {
  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "ID siswa tidak valid." }, { status: 400 });
  }
  const format = formatSchema.safeParse(
    request.nextUrl.searchParams.get("format") || "png",
  );
  if (!format.success) {
    return NextResponse.json(
      { error: "Format QR harus png atau svg." },
      { status: 400 },
    );
  }
  const { studentId } = parsedParams.data;

  // 1. Cek autentikasi & peran pengguna
  const { user, profile, authUnavailable } = await getCurrentUserWithProfile();

  if (authUnavailable) {
    return NextResponse.json(
      { error: "Layanan login sedang terganggu. Coba lagi sebentar lagi." },
      { status: 503 },
    );
  }
  if (!user || !profile || !profile.active) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan" },
      { status: 401 },
    );
  }

  // 2. Admin dan wali kelas dapat melihat QR sesuai kewenangannya. Siswa
  // hanya dapat meminta QR yang terhubung ke akunnya sendiri.
  if (
    profile.role !== "admin" &&
    profile.role !== "wali_kelas" &&
    profile.role !== "siswa"
  ) {
    return NextResponse.json(
      { error: "Anda tidak memiliki akses untuk melihat kode QR siswa." },
      { status: 403 },
    );
  }

  const supabase = await createClient();
  let authorizedStudentId = studentId;

  if (profile.role === "siswa") {
    const { data: studentProfiles, error: ownerError } = await supabase.rpc(
      "get_student_portal_profile",
    );
    if (ownerError) {
      console.error("Could not verify student QR ownership", {
        code: ownerError.code,
        message: ownerError.message,
      });
      return NextResponse.json(
        { error: "Gagal memverifikasi kepemilikan kartu QR." },
        { status: 500 },
      );
    }

    const ownStudentId = studentProfiles?.[0]?.student_id;
    if (!isOwnStudentQrRequest(studentId, ownStudentId)) {
      return NextResponse.json(
        { error: "Anda hanya dapat melihat kode QR milik sendiri." },
        { status: 403 },
      );
    }
    authorizedStudentId = ownStudentId;
  }

  // 3. Ambil data siswa (fallback ke supabase biasa jika service role belum diset)
  let studentClient = supabase;
  if (profile.role === "siswa") {
    try {
      studentClient = createAdminClient();
    } catch (adminErr) {
      console.warn(
        "Admin client unavailable for QR lookup, falling back to session client:",
        adminErr instanceof Error ? adminErr.message : String(adminErr),
      );
    }
  }

  const { data: student, error: studentError } = await studentClient
    .from("students")
    .select("id, class_id, qr_version")
    .eq("id", authorizedStudentId)
    .eq("active", true)
    .maybeSingle();

  if (studentError) {
    console.error("Could not load student QR data", {
      code: studentError.code,
      message: studentError.message,
    });
    return NextResponse.json(
      { error: "Gagal memuat data kartu QR." },
      { status: 500 },
    );
  }
  if (!student) {
    return NextResponse.json(
      { error: "Siswa tidak ditemukan" },
      { status: 404 },
    );
  }

  // 4. Jika peran adalah wali_kelas, pastikan siswa berada di kelas yang dibina
  if (profile.role === "wali_kelas") {
    const { data: ownedClass } = await supabase
      .from("classes")
      .select("id")
      .eq("id", student.class_id)
      .eq("homeroom_teacher_id", user.id)
      .maybeSingle();

    if (!ownedClass) {
      return NextResponse.json(
        { error: "403 Forbidden: Anda bukan wali kelas dari siswa ini" },
        { status: 403 },
      );
    }
  }

  // 5. Tanda tangani payload & render QR dalam satu try/catch aman
  const cacheControl =
    profile.role === "siswa" ? "private, no-store" : "private, max-age=3600";

  try {
    const payload = signPayload(student.id, student.qr_version || 1);

    if (format.data === "svg") {
      const svg = await QRCode.toString(payload, {
        type: "svg",
        margin: 1,
        width: 256,
        errorCorrectionLevel: "M",
      });
      return new NextResponse(svg, {
        headers: {
          "Content-Type": "image/svg+xml",
          "Cache-Control": cacheControl,
        },
      });
    }

    const buffer = await QRCode.toBuffer(payload, {
      type: "png",
      margin: 1,
      width: 256,
      errorCorrectionLevel: "M",
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": cacheControl,
      },
    });
  } catch (err) {
    console.error("QR generation failed", err);
    return NextResponse.json(
      {
        error:
          "Gagal membuat kode QR: " +
          (err instanceof Error ? err.message : String(err)),
      },
      { status: 500 },
    );
  }
}