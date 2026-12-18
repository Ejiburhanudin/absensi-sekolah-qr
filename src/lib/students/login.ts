import { createHash } from "node:crypto";

export function studentLoginEmail(nis: string): string {
  const normalizedNis = nis.trim();
  const digest = createHash("sha256").update(normalizedNis).digest("hex");
  return `student-${digest}@login.absensi.invalid`;
}
