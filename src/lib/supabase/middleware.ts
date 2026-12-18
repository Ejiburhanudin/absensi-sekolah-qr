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

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy.supabase.co";
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "dummy-anon-key";

  const supabase = createServerClient<Database>(
    supabaseUrl,
    supabaseKey,
    {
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
    },
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  // Jika belum login dan mengakses halaman selain /login atau /403
  if (!user) {
    if (authError?.name === "AuthRetryableFetchError") {
      return response;
    }
    if (pathname !== "/login" && pathname !== "/403") {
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

  const profile = profileData as unknown as Pick<Profile, "role" | "active"> | null;

  // Jika akun tidak aktif
  if (profile && !profile.active) {
    await supabase.auth.signOut();
    const loginUrl = new URL("/login?error=inactive", request.url);
    return preserveResponseCookies(response, NextResponse.redirect(loginUrl));
  }

  const role = profile?.role;

  // Jika user sudah login dan membuka /login atau root /, redirect ke dashboard
  if ((pathname === "/login" || pathname === "/") && profile?.active) {
    const dashboardUrl = new URL("/dashboard", request.url);
    return preserveResponseCookies(
      response,
      NextResponse.redirect(dashboardUrl),
    );
  }

  // Proteksi rute berbasis role di middleware
  if (pathname.startsWith("/scanner")) {
    if (role !== "admin" && role !== "wali_kelas" && role !== "guru") {
      const forbiddenUrl = new URL("/403", request.url);
      return preserveResponseCookies(
        response,
        NextResponse.rewrite(forbiddenUrl, { status: 403 }),
      );
    }
  }

  // Admin-only paths
  const adminOnlyPaths = [
    "/siswa",
    "/kelas",
    "/jadwal",
    "/guru",
    "/pengaturan",
    "/notifikasi",
    "/audit",
    "/permintaan-absensi",
  ];
  if (adminOnlyPaths.some((p) => pathname.startsWith(p))) {
    if (role !== "admin") {
      const forbiddenUrl = new URL("/403", request.url);
      return preserveResponseCookies(
        response,
        NextResponse.rewrite(forbiddenUrl, { status: 403 }),
      );
    }
  }

  // Halaman kelas binaan hanya tersedia untuk admin dan wali kelas.
  if (pathname.startsWith("/kelas-saya")) {
    if (role !== "admin" && role !== "wali_kelas") {
      const forbiddenUrl = new URL("/403", request.url);
      return preserveResponseCookies(
        response,
        NextResponse.rewrite(forbiddenUrl, { status: 403 }),
      );
    }
  }

  // Guru dan wali kelas dapat mengabsen kelas yang ditugaskan.
  if (pathname.startsWith("/absensi-manual")) {
    if (role !== "guru" && role !== "wali_kelas") {
      const forbiddenUrl = new URL("/403", request.url);
      return preserveResponseCookies(
        response,
        NextResponse.rewrite(forbiddenUrl, { status: 403 }),
      );
    }
  }

  return response;
}
