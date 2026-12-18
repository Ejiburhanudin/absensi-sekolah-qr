"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  updateStudentPasswordAction,
  type PasswordActionState,
} from "@/app/actions/student-password";

export function StudentPasswordForm() {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<
    PasswordActionState,
    FormData
  >(updateStudentPasswordAction, null);

  useEffect(() => {
    if (state?.success) router.replace("/dashboard");
  }, [router, state?.success]);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      {state?.error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {state.error}
        </p>
      )}
      <label className="block space-y-1.5 text-sm font-medium">
        Kata sandi baru
        <input
          name="password"
          type="password"
          required
          minLength={10}
          maxLength={72}
          autoComplete="new-password"
          className="w-full rounded-lg border border-input bg-background px-3 py-2"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium">
        Ulangi kata sandi baru
        <input
          name="confirmation"
          type="password"
          required
          minLength={10}
          maxLength={72}
          autoComplete="new-password"
          className="w-full rounded-lg border border-input bg-background px-3 py-2"
        />
      </label>
      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-background disabled:opacity-50"
      >
        {isPending ? "Menyimpan..." : "Simpan kata sandi"}
      </button>
    </form>
  );
}
