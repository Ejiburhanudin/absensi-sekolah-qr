"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { markAttendanceCorrectionRequestsReadAction } from "@/app/actions/attendance-corrections";

export function MarkCorrectionRequestsRead({
  requestIds,
}: {
  requestIds: string[];
}) {
  const router = useRouter();
  const lastMarkedKey = useRef("");
  const [error, setError] = useState<string | null>(null);
  const requestKey = requestIds.join(",");

  useEffect(() => {
    if (!requestKey || lastMarkedKey.current === requestKey) return;
    lastMarkedKey.current = requestKey;

    void markAttendanceCorrectionRequestsReadAction(requestIds)
      .then((result) => {
        if (!result.success) {
          setError(result.error ?? "Status baca permintaan gagal disimpan.");
          return;
        }
        router.refresh();
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error
            ? cause.message
            : "Status baca permintaan gagal disimpan.",
        );
      });
  }, [requestIds, requestKey, router]);

  if (!error) return null;

  return (
    <p className="text-sm text-red-700" role="alert">
      {error}
    </p>
  );
}
