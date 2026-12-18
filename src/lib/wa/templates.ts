import type { NotificationType } from "@/types/database";

export interface NotificationTemplates {
  template_check_in: string;
  template_late: string;
  template_check_out: string;
  template_absent: string;
  template_parent_portal: string;
}

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplates = {
  template_check_in:
    "Yth. Orang tua/wali {nama_ortu}, {nama_siswa} ({kelas}) telah hadir di sekolah pukul {jam}.",
  template_late:
    "Yth. Orang tua/wali {nama_ortu}, {nama_siswa} ({kelas}) telah hadir di sekolah pukul {jam}. Keterangan: terlambat.",
  template_check_out: "{nama_siswa} telah meninggalkan sekolah pukul {jam}.",
  template_absent: "{nama_siswa} tidak hadir hari ini tanpa keterangan.",
  template_parent_portal:
    "Yth. Orang tua/wali {nama_ortu}, pantau kehadiran {nama_siswa} ({kelas}) melalui tautan pribadi ini: {link}",
};

export type NotificationTemplateKey =
  | "template_check_in"
  | "template_late"
  | "template_check_out"
  | "template_absent"
  | "template_parent_portal";

export function getTemplateKey(
  type: NotificationType,
  attendanceStatus?: string,
): NotificationTemplateKey {
  if (type === "check_out") return "template_check_out";
  if (type === "absent") return "template_absent";
  if (type === "parent_portal") return "template_parent_portal";
  return attendanceStatus === "terlambat"
    ? "template_late"
    : "template_check_in";
}

export function renderNotificationTemplate(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(/\{([a-z_]+)\}/g, (placeholder, key: string) =>
    Object.hasOwn(values, key) ? values[key] : placeholder,
  );
}
