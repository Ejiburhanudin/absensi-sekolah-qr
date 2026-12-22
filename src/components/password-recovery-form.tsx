"use client";

import { useActionState } from "react";
import Link from "next/link";
import { completePasswordResetAction } from "@/app/actions/password-recovery";
import type { PasswordRecoveryActionState } from "@/types/password-recovery";

export function PasswordRecoveryForm({ code }: { code: string }) {
  const [state, formAction, isPending] = useActionState<
    PasswordRecoveryActionState,
    FormData
  >(completePasswordResetAction, null);

  return (
    <div className="space-y-4">
      {state?.success ? (
        <>
          <p
            className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
            role="status"
          >
            Kata sandi berhasil diubah. Silakan masuk menggunakan kata sandi
            baru.
          </p>
          <Link
            className="block rounded-md bg-foreground px-4 py-2.5 text-center text-sm font-medium text-background"
            href="/login"
          >
            Ke halaman login
          </Link>
        </>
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
          <input name="code" type="hidden" value={code} />
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Kata sandi baru
            <input
              autoComplete="new-password"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              maxLength={72}
              minLength={10}
              name="password"
              required
              type="password"
            />
          </label>
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Ulangi kata sandi baru
            <input
              autoComplete="new-password"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              maxLength={72}
              minLength={10}
              name="confirmation"
              required
              type="password"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Gunakan minimal 10 karakter.
          </p>
          <button
            className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-50"
            disabled={isPending}
            type="submit"
          >
            {isPending ? "Menyimpan..." : "Simpan kata sandi baru"}
          </button>
        </form>
      )}
    </div>
  );
}
