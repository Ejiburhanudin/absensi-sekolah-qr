"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  requestPasswordResetAction,
} from "@/app/actions/password-recovery";
import type { PasswordRecoveryActionState } from "@/types/password-recovery";

export function PasswordResetRequestForm() {
  const [state, formAction, isPending] = useActionState<
    PasswordRecoveryActionState,
    FormData
  >(requestPasswordResetAction, null);

  return (
    <div className="space-y-4">
      {state?.success ? (
        <p
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          Jika email terdaftar sebagai akun staf, tautan reset akan dikirim.
          Periksa kotak masuk dan folder spam. Akun siswa tidak memiliki email
          login; hubungi administrator untuk reset kata sandi siswa.
        </p>
      ) : (
        <form action={formAction} className="space-y-4">
          {state?.error && (
            <p
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {state.error}
            </p>
          )}
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Email akun guru, wali kelas, atau admin
            <input
              autoComplete="email"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              maxLength={254}
              name="email"
              placeholder="nama@sekolah.sch.id"
              required
              type="email"
            />
          </label>
          <p className="text-xs leading-5 text-muted-foreground">
            Siswa masuk menggunakan NIS dan tidak menerima tautan email. Minta
            administrator mereset kata sandi akun siswa.
          </p>
          <button
            className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-50"
            disabled={isPending}
            type="submit"
          >
            {isPending ? "Memproses..." : "Kirim tautan reset"}
          </button>
        </form>
      )}
      <Link
        className="block text-center text-sm font-medium text-blue-700 hover:underline"
        href="/login"
      >
        Kembali ke halaman login
      </Link>
    </div>
  );
}
