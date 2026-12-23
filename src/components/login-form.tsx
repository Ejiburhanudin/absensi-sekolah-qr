"use client";

import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { loginAction, type ActionResult } from "@/app/actions/auth";
import { createCaptcha } from "@/app/actions/captcha";

const inputClass =
  "block w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm text-foreground shadow-xs outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/40 disabled:opacity-50";

export function LoginForm() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [captcha, setCaptcha] = useState("");
  const [state, formAction, isPending] = useActionState<ActionResult | null, FormData>(
    loginAction,
    null,
  );

  // Kode baru saat halaman dibuka dan setiap kali login gagal
  useEffect(() => {
    createCaptcha().then(setCaptcha);
  }, [state]);

  function refreshCaptcha() {
    setCaptcha("");
    createCaptcha().then(setCaptcha);
  }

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
        <label htmlFor="identifier" className="block text-sm font-medium text-foreground">
          Email atau NIS
        </label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          required
          autoComplete="username"
          placeholder="Email staf atau NIS siswa"
          className={inputClass}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="password" className="block text-sm font-medium text-foreground">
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
            className={`${inputClass} pr-11`}
          />
          <button
            type="button"
            aria-label={passwordVisible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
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

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="select-none text-2xl font-bold tracking-widest text-foreground">
            {captcha || "....."}
          </span>
          <button
            type="button"
            aria-label="Ganti kode"
            onClick={refreshCaptcha}
            className="rounded-md p-2 text-muted-foreground transition hover:text-foreground"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <input
          key={captcha}
          name="captcha"
          type="text"
          required
          maxLength={5}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-label="Kode captcha"
          placeholder="MASUKKAN KODE DI ATAS"
          onInput={(event) => {
            event.currentTarget.value = event.currentTarget.value.toUpperCase();
          }}
          className={inputClass}
        />
      </div>

      <button
        type="submit"
        disabled={isPending || !captcha}
        className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Sedang Masuk..." : "Login"}
      </button>
    </form>
  );
}