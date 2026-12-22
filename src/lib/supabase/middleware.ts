import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database, Profile } from "@/types/database";

function preserveResponseCookies(
  source: NextResponse,
  destination: NextResponse,
): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    destination.cookies.set(cookie);
  }
  return destination;
}

// Cocokkan path secara tepat: "/kelas" cocok dengan "/kelas" dan "/kelas/..."
// tetapi TIDAK dengan "/kelas-saya".
function matchesPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function matchesAny(pathname: string, bases: string[]): boolean {
  return bases.some((base) => matchesPath(pathname, base));
}

// Hanya admin.
const adminOnlyPaths = [
  "/siswa",
  "/kelas",
  "/guru",
  "/pengaturan",
  "/notifikasi",
  "/audit",
];

// Admin, wali kelas, dan guru.
const teacherPaths = ["/kelas-saya", "/permintaan-absensi", "/jadwal"];

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/demo" && process.env.NODE_ENV === "development") {
    return NextResponse.next({
      request: { headers: request.headers },
    });
  }

  if (pathname === "/p" || pathname.startsWith("/p/")) {
    return NextResponse.next({
      request: { headers: request.headers },
    });
  }

  if (request.nextUrl.pathname.startsWith("/api/cron/")) {
    return NextResponse.next({
      request: { headers: request.headers },
    });
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy.supabase.co";
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "dummy-anon-key";

  const supabase = createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  // Jika belum login dan mengakses halaman selain /login atau /403
  if (!user) {
    if (authError?.name === "AuthRetryableFetchError") {
      return response;
    }
    const publicPaths = [
      "/login",
      "/403",
      "/lupa-sandi",
      "/reset-sandi",
      "/informasi-sistem",
    ];
    if (!publicPaths.includes(pathname)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirectTo", pathname);
      return preserveResponseCookies(
        response,
        NextResponse.redirect(loginUrl),
      );
    }
    return response;
  }

  // Jika sudah login, ambil profile & role
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Could not verify session profile", {
      code: profileError.code,
    });
    return response;
  }

  const profile = profileData as unknown as Pick<
    Profile,
    "role" | "active"
  > | null;

  // Jika akun tidak aktif
  if (profile && !profile.active) {
    await supabase.auth.signOut();
    const loginUrl = new URL("/login?error=inactive", request.url);
    return preserveResponseCookies(response, NextResponse.redirect(loginUrl));
  }

  const role = profile?.role;

  const forbidden = () =>
    preserveResponseCookies(
      response,
      NextResponse.rewrite(new URL("/403", request.url), { status: 403 }),
    );

  // Jika user sudah login dan membuka /login atau root /, redirect ke dashboard
  if ((pathname === "/login" || pathname === "/") && profile?.active) {
    const dashboardUrl = new URL("/dashboard", request.url);
    return preserveResponseCookies(
      response,
      NextResponse.redirect(dashboardUrl),
    );
  }

  // Scanner
  if (matchesPath(pathname, "/scanner")) {
    if (role !== "admin" && role !== "wali_kelas" && role !== "guru") {
      return forbidden();
    }
  }

  // Rute khusus admin
  if (matchesAny(pathname, adminOnlyPaths)) {
    if (role !== "admin") {
      return forbidden();
    }
  }

  // Kelas saya, permintaan koreksi absensi, dan jadwal: admin, wali kelas, guru.
  // Pembatasan data per kelas tetap ditegakkan oleh halaman/RLS.
  if (matchesAny(pathname, teacherPaths)) {
    if (role !== "admin" && role !== "wali_kelas" && role !== "guru") {
      return forbidden();
    }
  }

  // Guru dan wali kelas dapat mengabsen kelas yang ditugaskan.
  if (matchesPath(pathname, "/absensi-manual")) {
    if (role !== "guru" && role !== "wali_kelas") {
      return forbidden();
    }
  }

  return response;
}