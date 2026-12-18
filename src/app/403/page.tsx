import Link from "next/link";

export const metadata = {
  title: "403 - Akses Ditolak | Absensi Sekolah QR",
};

export default function ForbiddenPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 text-center dark:bg-zinc-950">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-8 shadow-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-3xl text-red-600 dark:bg-red-950/60 dark:text-red-400">
          🚫
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          403 - Akses Ditolak
        </h1>
        <p className="text-sm text-muted-foreground">
          Anda tidak memiliki izin untuk mengakses halaman ini. Halaman ini dibatasi berdasarkan peran akun Anda.
        </p>
        <div className="pt-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
