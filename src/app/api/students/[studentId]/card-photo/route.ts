import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getStudentCardPhotoPath,
  isMissingStudentCardPhoto,
  STUDENT_CARD_PHOTOS_BUCKET,
} from "@/lib/qr/card-photo-storage";
import { readPhotoUpload } from "@/lib/qr/photo-upload";

interface RouteParams {
  params: Promise<{ studentId: string }>;
}

const paramsSchema = z.object({ studentId: z.uuid() });

type PhotoAccess =
  | {
      studentId: string;
      adminClient: ReturnType<typeof createAdminClient>;
    }
  | { response: NextResponse };

async function authorizePhotoAccess(studentId: string): Promise<PhotoAccess> {
  const { user, profile, authUnavailable } = await getCurrentUserWithProfile();
  if (authUnavailable) {
    return {
      response: NextResponse.json(
        { error: "Layanan login sedang terganggu. Coba lagi sebentar lagi." },
        { status: 503 },
      ),
    };
  }
  if (!user || !profile || !profile.active) {
    return {
      response: NextResponse.json(
        { error: "Autentikasi diperlukan." },
        { status: 401 },
      ),
    };
  }
  if (!["admin", "wali_kelas", "siswa"].includes(profile.role)) {
    return {
      response: NextResponse.json(
        { error: "Anda tidak memiliki akses ke foto kartu siswa." },
        { status: 403 },
      ),
    };
  }

  const supabase = await createClient();
  if (profile.role === "siswa") {
    const { data: studentProfiles, error } = await supabase.rpc(
      "get_student_portal_profile",
    );
    if (error) {
      console.error("Could not verify student card photo ownership", {
        code: error.code,
      });
      return {
        response: NextResponse.json(
          { error: "Gagal memverifikasi kepemilikan foto kartu." },
          { status: 500 },
        ),
      };
    }
    if (studentProfiles?.[0]?.student_id !== studentId) {
      return {
        response: NextResponse.json(
          { error: "Anda hanya dapat mengelola foto kartu milik sendiri." },
          { status: 403 },
        ),
      };
    }
  }

  const adminClient = createAdminClient();
  const { data: student, error: studentError } = await adminClient
    .from("students")
    .select("id, class_id")
    .eq("id", studentId)
    .eq("active", true)
    .maybeSingle();
  if (studentError) {
    console.error("Could not load student for card photo", {
      code: studentError.code,
    });
    return {
      response: NextResponse.json(
        { error: "Gagal memuat data siswa." },
        { status: 500 },
      ),
    };
  }
  if (!student) {
    return {
      response: NextResponse.json(
        { error: "Siswa tidak ditemukan." },
        { status: 404 },
      ),
    };
  }

  if (profile.role === "wali_kelas") {
    const { data: allowedClass, error } = await supabase
      .from("classes")
      .select("id")
      .eq("id", student.class_id)
      .eq("homeroom_teacher_id", user.id)
      .maybeSingle();
    if (error) {
      console.error("Could not verify homeroom access to card photo", {
        code: error.code,
      });
      return {
        response: NextResponse.json(
          { error: "Gagal memverifikasi akses ke kelas siswa." },
          { status: 500 },
        ),
      };
    }
    if (!allowedClass) {
      return {
        response: NextResponse.json(
          { error: "Anda tidak memiliki akses ke foto siswa di kelas ini." },
          { status: 403 },
        ),
      };
    }
  }

  return { studentId, adminClient };
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "ID siswa tidak valid." }, { status: 400 });
  }

  const access = await authorizePhotoAccess(parsedParams.data.studentId);
  if ("response" in access) return access.response;

  const { data, error } = await access.adminClient.storage
    .from(STUDENT_CARD_PHOTOS_BUCKET)
    .download(getStudentCardPhotoPath(access.studentId));
  if (error) {
    if (isMissingStudentCardPhoto(error)) {
      return NextResponse.json({ error: "Foto kartu belum tersedia." }, { status: 404 });
    }
    console.error("Could not download student card photo", {
      statusCode: error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal memuat foto kartu." },
      { status: 500 },
    );
  }

  return new NextResponse(new Uint8Array(await data.arrayBuffer()), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "ID siswa tidak valid." }, { status: 400 });
  }

  const access = await authorizePhotoAccess(parsedParams.data.studentId);
  if ("response" in access) return access.response;

  const photoUpload = await readPhotoUpload(request);
  if ("error" in photoUpload) {
    return NextResponse.json(
      { error: photoUpload.error },
      { status: photoUpload.status },
    );
  }

  const base64 = photoUpload.photoDataUrl.slice(
    "data:image/jpeg;base64,".length,
  );
  const imageBytes = Buffer.from(base64, "base64");
  const { error } = await access.adminClient.storage
    .from(STUDENT_CARD_PHOTOS_BUCKET)
    .upload(getStudentCardPhotoPath(access.studentId), imageBytes, {
      contentType: "image/jpeg",
      cacheControl: "0",
      upsert: true,
    });
  if (error) {
    console.error("Could not save student card photo", {
      statusCode: error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal menyimpan foto kartu." },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Foto kartu berhasil disimpan." });
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "ID siswa tidak valid." }, { status: 400 });
  }

  const access = await authorizePhotoAccess(parsedParams.data.studentId);
  if ("response" in access) return access.response;

  const { error } = await access.adminClient.storage
    .from(STUDENT_CARD_PHOTOS_BUCKET)
    .remove([getStudentCardPhotoPath(access.studentId)]);
  if (error) {
    console.error("Could not remove student card photo", {
      statusCode: error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal menghapus foto kartu." },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Foto kartu berhasil dihapus." });
}
