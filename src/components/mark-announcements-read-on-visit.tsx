"use client";

import { useEffect, useState, useTransition } from "react";
import { markStudentAnnouncementsReadAction } from "@/app/actions/announcement-reads";

export function MarkAnnouncementsReadOnVisit({
  announcementIds,
}: {
  announcementIds: string[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (announcementIds.length === 0) return;

    let active = true;
    startTransition(async () => {
      try {
        const result =
          await markStudentAnnouncementsReadAction(announcementIds);
        if (active && !result.success) {
          setError(result.error ?? "Gagal memperbarui status pengumuman.");
        }
      } catch (actionError) {
        if (active) {
          setError(
            actionError instanceof Error
              ? actionError.message
              : "Gagal memperbarui status pengumuman.",
          );
        }
      }
    });

    return () => {
      active = false;
    };
  }, [announcementIds]);

  if (!error) return null;

  return (
    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
      {error}
    </p>
  );
}
