"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export function AuthRetry() {
  const router = useRouter();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      router.refresh();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [router]);

  const retry = () => {
    setChecking(true);
    router.refresh();
    window.setTimeout(() => setChecking(false), 1200);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section
        aria-labelledby="auth-retry-title"
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-7 text-center shadow-sm"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <RefreshCw className={`h-6 w-6 ${checking ? "animate-spin" : ""}`} />
        </div>
        <h1
          className="mt-5 text-xl font-bold text-foreground"
          id="auth-retry-title"
        >
          Koneksi autentikasi sedang terganggu
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sesi Anda belum dihapus. Kami akan mencoba memeriksa ulang secara
          otomatis. Periksa koneksi internet, atau tekan tombol di bawah.
        </p>
        <button
          className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-70"
          disabled={checking}
          onClick={retry}
          type="button"
        >
          <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
          {checking ? "Memeriksa..." : "Coba lagi"}
        </button>
      </section>
    </main>
  );
}
