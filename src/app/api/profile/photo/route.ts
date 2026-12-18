import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/auth";
import {
  getAccountProfilePhotoPath,
  isMissingStudentCardPhoto,
  STUDENT_CARD_PHOTOS_BUCKET,
} from "@/lib/qr/card-photo-storage";
import { readPhotoUpload } from "@/lib/qr/photo-upload";
import { createAdminClient } from "@/lib/supabase/admin";

type PhotoAccess =
  | {
      userId: string;
      adminClient: ReturnType<typeof createAdminClient>;
    }
  | { response: NextResponse };

async function authorizeProfilePhoto(): Promise<PhotoAccess> {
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
  if (!["guru", "wali_kelas"].includes(profile.role)) {
    return {
      response: NextResponse.json(
        { error: "Foto profil ini hanya tersedia untuk akun guru." },
        { status: 403 },
      ),
    };
  }

  return { userId: user.id, adminClient: createAdminClient() };
}

export async function GET() {
  const access = await authorizeProfilePhoto();
  if ("response" in access) return access.response;

  const { data, error } = await access.adminClient.storage
    .from(STUDENT_CARD_PHOTOS_BUCKET)
    .download(getAccountProfilePhotoPath(access.userId));
  if (error) {
    if (isMissingStudentCardPhoto(error)) {
      return NextResponse.json(
        { error: "Foto profil belum tersedia." },
        { status: 404 },
      );
    }
    console.error("Could not download teacher profile photo", {
      statusCode: error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal memuat foto profil." },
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

export async function POST(request: NextRequest) {
  const access = await authorizeProfilePhoto();
  if ("response" in access) return access.response;

  const photoUpload = await readPhotoUpload(request);
  if ("error" in photoUpload) {
    return NextResponse.json(
      { error: photoUpload.error },
      { status: photoUpload.status },
    );
  }

  const imageBytes = Buffer.from(
    photoUpload.photoDataUrl.slice("data:image/jpeg;base64,".length),
    "base64",
  );
  const { error } = await access.adminClient.storage
    .from(STUDENT_CARD_PHOTOS_BUCKET)
    .upload(getAccountProfilePhotoPath(access.userId), imageBytes, {
      contentType: "image/jpeg",
      cacheControl: "0",
      upsert: true,
    });
  if (error) {
    console.error("Could not save teacher profile photo", {
      statusCode: error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal menyimpan foto profil." },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Foto profil berhasil disimpan." });
}

export async function DELETE() {
  const access = await authorizeProfilePhoto();
  if ("response" in access) return access.response;

  const { error } = await access.adminClient.storage
    .from(STUDENT_CARD_PHOTOS_BUCKET)
    .remove([getAccountProfilePhotoPath(access.userId)]);
  if (error) {
    console.error("Could not remove teacher profile photo", {
      statusCode: error.statusCode,
    });
    return NextResponse.json(
      { error: "Gagal menghapus foto profil." },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Foto profil berhasil dihapus." });
}
