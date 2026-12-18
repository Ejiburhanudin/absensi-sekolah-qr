import React from "react";
import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signPayload } from "@/lib/qr/server";
import { StudentCardsDocument, type StudentCardData } from "@/lib/qr/pdf-template";
import { cardPrintInputSchema, type CardPrintInput } from "@/lib/qr/card-print-input";
import {
  getStudentCardPhotoPath,
  isMissingStudentCardPhoto,
  STUDENT_CARD_PHOTOS_BUCKET,
} from "@/lib/qr/card-photo-storage";
import type { Student, Class, AttendanceSettings } from "@/types/database";

const MAX_BODY_BYTES = 4 * 1024 * 1024;

async function createStudentCardsPdf(input: CardPrintInput) {
  // 1. Cek autentikasi & peran pengguna
  const { user, profile, authUnavailable } =
    await getCurrentUserWithProfile();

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

  // Hanya admin dan wali_kelas yang boleh mencetak kartu (guru mendapat 403)
  if (profile.role !== "admin" && profile.role !== "wali_kelas") {
    return NextResponse.json(
      { error: "403 Forbidden: Anda tidak memiliki akses untuk mencetak kartu siswa" },
      { status: 403 },
    );
  }

  const supabase = await createClient();
  const { classId, studentIds, photos } = input;

  // 2. Ambil nama sekolah dari konfigurasi database atau environment
  let schoolName = process.env.NEXT_PUBLIC_SCHOOL_NAME || "SMP NEGERI 1 INDONESIA";
  const { data: settingsData } = await supabase
    .from("attendance_settings")
    .select("*")
    .maybeSingle();

  const settings = settingsData as unknown as AttendanceSettings | null;
  if (settings && (settings as unknown as { school_name?: string }).school_name) {
    schoolName = (settings as unknown as { school_name: string }).school_name;
  }

  // 3. Bangun query siswa
  let query = supabase
    .from("students")
    .select("id, nis, full_name, qr_version, class_id, classes(name)")
    .eq("active", true)
    .order("nis", { ascending: true });

  if (profile.role === "wali_kelas") {
    // Wali kelas hanya boleh mencetak kartu siswa di kelas binaannya
    const { data: myClasses } = await supabase
      .from("classes")
      .select("id")
      .eq("homeroom_teacher_id", user.id);

    const allowedClassIds = (myClasses || []).map((c) => c.id);
    if (allowedClassIds.length === 0) {
      return NextResponse.json(
        { error: "Anda belum ditugaskan sebagai wali kelas untuk kelas mana pun." },
        { status: 403 },
      );
    }
    query = query.in("class_id", allowedClassIds);
  }

  if (classId) {
    query = query.eq("class_id", classId);
  } else if (studentIds) {
    query = query.in("id", studentIds);
  }

  const { data: studentsData, error: studentsError } = await query;

  if (studentsError) {
    return NextResponse.json(
      { error: "Gagal mengambil data siswa: " + studentsError.message },
      { status: 500 },
    );
  }

  const rawStudents = (studentsData || []) as unknown as Array<
    Student & { classes?: Class | null }
  >;

  if (rawStudents.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada data siswa yang ditemukan untuk dicetak" },
      { status: 404 },
    );
  }

  const selectedIds = new Set(rawStudents.map((student) => student.id));
  if (Object.keys(photos).some((studentId) => !selectedIds.has(studentId))) {
    return NextResponse.json(
      { error: "Foto harus berasal dari siswa yang dipilih untuk dicetak." },
      { status: 400 },
    );
  }

  const photoStorage = createAdminClient().storage.from(
    STUDENT_CARD_PHOTOS_BUCKET,
  );
  const loadStudentPhoto = async (student: (typeof rawStudents)[number]) => {
    const { data, error } = await photoStorage.download(
      getStudentCardPhotoPath(student.id),
    );
    if (error) {
      return {
        studentId: student.id,
        error: isMissingStudentCardPhoto(error) ? null : error,
        photoDataUrl: undefined,
      };
    }

    const base64 = Buffer.from(await data.arrayBuffer()).toString("base64");
    return {
      studentId: student.id,
      error: null,
      photoDataUrl: `data:image/jpeg;base64,${base64}`,
    };
  };
  const photoResults: Awaited<ReturnType<typeof loadStudentPhoto>>[] = [];
  for (let index = 0; index < rawStudents.length; index += 20) {
    const batch = rawStudents.slice(index, index + 20);
    photoResults.push(...(await Promise.all(batch.map(loadStudentPhoto))));
  }
  const photoFailure = photoResults.find((result) => result.error);
  if (photoFailure?.error) {
    console.error("Could not load student card photos for PDF", {
      statusCode: photoFailure.error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal memuat foto kartu siswa." },
      { status: 500 },
    );
  }
  const storedPhotos = new Map<string, string>();
  for (const result of photoResults) {
    if (result.photoDataUrl) {
      storedPhotos.set(result.studentId, result.photoDataUrl);
    }
  }

  // 4. Buat payload bertanda tangan & QR data URL untuk setiap siswa
  const cards: StudentCardData[] = await Promise.all(
    rawStudents.map(async (s) => {
      const ver = s.qr_version || 1;
      const signedPayload = signPayload(s.id, ver);

      // Render QR code ke Base64 Data URL (hanya payload bertanda tangan, tanpa data pribadi)
      const qrDataUrl = await QRCode.toDataURL(signedPayload, {
        margin: 1,
        width: 256,
        errorCorrectionLevel: "M",
      });

      return {
        id: s.id,
        nis: s.nis,
        fullName: s.full_name,
        className: s.classes?.name || "Kelas",
        qrDataUrl,
        qrVersion: ver,
        photoDataUrl: photos[s.id] ?? storedPhotos.get(s.id),
      };
    }),
  );

  // 5. Render dokumen PDF ke buffer
  try {
    const pdfDocument = React.createElement(StudentCardsDocument, {
      cards,
      schoolName,
    }) as unknown as React.ReactElement<DocumentProps>;
    const pdfBuffer = await renderToBuffer(pdfDocument);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="kartu_identitas_siswa.pdf"',
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Gagal membuat dokumen PDF: " + (err instanceof Error ? err.message : String(err)) },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const rawStudentIds = searchParams.get("studentIds");
  const parsedQuery = cardPrintInputSchema.safeParse({
    classId: searchParams.get("classId") || undefined,
    studentIds:
      rawStudentIds !== null
        ? rawStudentIds.split(",").map((studentId) => studentId.trim())
        : undefined,
    photos: {},
  });
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: "Parameter cetak kartu tidak valid." },
      { status: 400 },
    );
  }

  return createStudentCardsPdf(parsedQuery.data);
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Data foto terlalu besar. Kurangi jumlah foto lalu coba lagi." },
      { status: 413 },
    );
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return NextResponse.json(
      { error: "Data cetak kartu tidak dapat dibaca." },
      { status: 400 },
    );
  }

  let rawBody = "";
  let receivedBytes = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      receivedBytes += value.byteLength;
      if (receivedBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return NextResponse.json(
          { error: "Data foto terlalu besar. Kurangi jumlah foto lalu coba lagi." },
          { status: 413 },
        );
      }
      rawBody += decoder.decode(value, { stream: true });
    }
    rawBody += decoder.decode();
  } catch {
    return NextResponse.json(
      { error: "Data cetak kartu tidak dapat dibaca." },
      { status: 400 },
    );
  } finally {
    reader.releaseLock();
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Format data cetak kartu tidak valid." },
      { status: 400 },
    );
  }
  const parsed = cardPrintInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data cetak kartu tidak valid." },
      { status: 400 },
    );
  }

  return createStudentCardsPdf(parsed.data);
}
