export function normalizePhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("00")) {
    cleaned = cleaned.slice(2);
  }
  if (cleaned.startsWith("0")) {
    cleaned = `62${cleaned.slice(1)}`;
  } else if (!cleaned.startsWith("62") && cleaned.length > 0) {
    cleaned = `62${cleaned}`;
  }
  return cleaned;
}
