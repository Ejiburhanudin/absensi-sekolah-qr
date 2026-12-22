"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PublicLoginContent } from "@/types/password-recovery";

export function LivePublicLoginContent({
  initialContent,
}: {
  initialContent: PublicLoginContent;
}) {
  const [content, setContent] = useState(initialContent);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("public-login-content")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "public_login_content",
        },
        (payload) => {
          const next = payload.new as Partial<PublicLoginContent>;
          if (
            typeof next.system_info === "string" &&
            typeof next.cookie_policy === "string" &&
            typeof next.updated_at === "string"
          ) {
            setContent({
              system_info: next.system_info,
              cookie_policy: next.cookie_policy,
              updated_at: next.updated_at,
            });
          }
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Live system information subscription failed:", status);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <article className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <header className="border-b border-slate-200 pb-5">
          <p className="text-sm font-semibold tracking-wide text-blue-700">
            ABSENSI SEKOLAH QR
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Informasi sistem & kebijakan cookie
          </h1>
        </header>
        <section>
          <h2 className="text-lg font-semibold text-slate-900">
            Informasi sistem
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {content.system_info}
          </p>
        </section>
        <section className="border-t border-slate-200 pt-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Kebijakan cookie
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {content.cookie_policy}
          </p>
        </section>
        {content.updated_at && (
          <p className="text-xs text-slate-500">
            Terakhir diperbarui{" "}
            {new Intl.DateTimeFormat("id-ID", {
              dateStyle: "long",
              timeStyle: "short",
              timeZone: "Asia/Jakarta",
            }).format(new Date(content.updated_at))}
          </p>
        )}
        <a
          className="inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          href="/login"
        >
          Kembali ke login
        </a>
      </article>
    </main>
  );
}
