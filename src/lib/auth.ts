import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Database, AppRole, Profile } from "@/types/database";

export async function getCurrentUserWithProfile(): Promise<{
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  } | null;
  profile: Profile | null;
  authUnavailable: boolean;
}> {
  const cookieStore = await cookies();

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "dummy-anon-key",
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Ignored when in server component
          }
        },
      },
    },
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!user) {
    if (authError?.name === "AuthRetryableFetchError") {
      return { user: null, profile: null, authUnavailable: true };
    }
    return { user: null, profile: null, authUnavailable: false };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Could not verify user profile", { code: profileError.code });
    return {
      user: null,
      profile: null,
      authUnavailable: true,
    };
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      user_metadata: user.user_metadata,
    },
    profile: profile ? (profile as unknown as Profile) : null,
    authUnavailable: false,
  };
}

export async function requireRole(allowedRoles: AppRole[]): Promise<{
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  };
  profile: Profile;
}> {
  const { user, profile, authUnavailable } = await getCurrentUserWithProfile();

  if (authUnavailable) {
    redirect("/auth-unavailable");
  }

  if (!user || !profile || !profile.active) {
    redirect("/login");
  }

  if (!allowedRoles.includes(profile.role)) {
    redirect("/403");
  }

  return { user, profile };
}
