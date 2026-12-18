"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWhatsAppDeliveryMode, sendMessage } from "@/lib/wa";
import { normalizeIndonesianPhone } from "@/lib/wa/process-queue";

const retrySchema = z.object({ id: z.uuid() });
const testMessageSchema = z.object({
  phone: z.string().trim().min(1).max(40),
});

export async function retryNotification(formData: FormData): Promise<void> {
  await requireRole(["admin"]);
  const parsed = retrySchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) {
    throw new Error("ID notifikasi tidak valid.");
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("notification_queue")
    .update({
      status: "pending",
      attempts: 0,
      last_error: null,
      sent_at: null,
    })
    .eq("id", parsed.data.id)
    .eq("status", "failed");
  if (error) {
    throw new Error(`Gagal memasukkan ulang notifikasi: ${error.message}`);
  }

  revalidatePath("/notifikasi");
}

export interface TestMessageState {
  success: boolean;
  message: string;
}

export async function sendTestMessage(
  _previousState: TestMessageState | null,
  formData: FormData,
): Promise<TestMessageState> {
  await requireRole(["admin"]);
  const parsed = testMessageSchema.safeParse({ phone: formData.get("phone") });
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Nomor telepon tidak valid.",
    };
  }

  try {
    const phone = normalizeIndonesianPhone(parsed.data.phone);
    const mode = getWhatsAppDeliveryMode();
    if (mode === "disabled") {
      return {
        success: false,
        message:
          "Pengiriman dinonaktifkan. Gunakan WA_MOCK=true untuk simulasi, atau production dengan WA_MOCK=false untuk gateway nyata.",
      };
    }
    await sendMessage(phone, "Tes pesan dari sistem Absensi Sekolah QR.");
    return {
      success: true,
      message:
        mode === "mock"
          ? `Mode simulasi aktif. Pesan untuk ${phone} hanya dicatat di log server, tidak dikirim ke WhatsApp.`
        : `Meta menerima permintaan pesan uji untuk ${phone}. Ini belum mengonfirmasi bahwa pesan sudah diterima di perangkat tujuan.`,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Tes kirim WhatsApp gagal.",
    };
  }
}
