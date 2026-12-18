export interface ScanAnnouncementInput {
  tone: "success" | "warning" | "error" | "pending";
  status?: string;
  title: string;
  message: string;
  studentName?: string;
}

export function isExpectedSpeechSynthesisCancellation(error: string): boolean {
  return error === "canceled" || error === "interrupted";
}

export function buildScanAnnouncement(
  feedback: ScanAnnouncementInput,
): string | null {
  const name = feedback.studentName?.trim();
  if (!name) return null;

  if (feedback.tone === "pending") {
    return `${name}, scan tersimpan dan menunggu verifikasi server.`;
  }
  if (feedback.tone === "success" && feedback.status === "Pulang") {
    return `${name}, telah tercatat pulang.`;
  }
  if (feedback.tone === "success") {
    return `${name}, hadir tepat waktu.`;
  }
  if (feedback.tone === "warning" && feedback.status === "Terlambat") {
    return `${name}, tercatat terlambat.`;
  }
  if (feedback.tone === "warning" && feedback.title === "Scan duplikat") {
    return `${name}, pemindaian duplikat. ${feedback.message}`;
  }

  return null;
}
