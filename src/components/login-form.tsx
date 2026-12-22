"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { loginAction, type ActionResult } from "@/app/actions/auth";

export function LoginForm() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [state, formAction, isPending] = useActionState<ActionResult | null, FormData>(
    loginAction,
    null,
  );

  return (
    <form action={formAction} className="w-full min-w-0 space-y-4">
      {state?.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300"
        >
          {state.error}
        </div>
      )}

      <div className="space-y-2">
        <label
          htmlFor="identifier"
          className="block text-sm font-medium text-foreground"
        >
          Email atau NIS
        </label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          required
          autoComplete="username"
          placeholder="Email staf atau NIS siswa"
          className="block w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/40 disabled:opacity-50"
        />
        <p className="text-xs text-muted-foreground">
          Guru dan wali kelas masuk menggunakan email akun. Jika sandi baru
          direset, gunakan sandi dari reset yang paling terakhir.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="password"
          className="block text-sm font-medium text-foreground"
        >
          Kata Sandi
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={passwordVisible ? "text" : "password"}
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className="block w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 pr-11 text-sm text-foreground shadow-xs outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/40 disabled:opacity-50"
          />
          <button
            type="button"
            aria-label={
              passwordVisible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
            }
            aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible((visible) => !visible)}
            className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-md text-muted-foreground transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {passwordVisible ? (
              <EyeOff aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Eye aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Sedang Masuk..." : "Masuk ke Sistem"}
      </button>
    </form>
  );
}
