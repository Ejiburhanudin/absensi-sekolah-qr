import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCronAuthorized } from "@/lib/wa/cron-auth";
import { processPendingNotifications } from "@/lib/wa/process-queue";
import type {
  NotificationQueueRepository,
  PendingNotification,
} from "@/lib/wa/process-queue";
import { sendMessage } from "@/lib/wa";
import { createParentAccessLink } from "@/lib/parent-portal/server";

function createQueueRepository(): NotificationQueueRepository {
  const supabase = createAdminClient();
  return {
    async listPending(limit) {
      const { data, error } = await supabase
        .from("notification_queue")
        .select("id, student_id, type, message, attempts")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return data ?? [];
    },
    async findRecipient(studentId) {
      const { data, error } = await supabase
        .from("students")
        .select("parent_phone, wa_opt_in")
        .eq("id", studentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async update(id, values) {
      const { error } = await supabase
        .from("notification_queue")
        .update(values)
        .eq("id", id);
      if (error) throw error;
    },
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!isCronAuthorized(request)) {
    return NextResponse.json(
      { success: false, message: "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    const summary = await processPendingNotifications({
      repository: createQueueRepository(),
      sender: { sendMessage },
      prepareMessage: async (notification: PendingNotification) => {
        if (notification.type !== "parent_portal") return notification.message;
        if (!notification.message.includes("{link}")) {
          throw new Error("Template tautan portal orang tua harus memuat {link}.");
        }

        const link = await createParentAccessLink(notification.student_id);
        return notification.message.replaceAll("{link}", link.url);
      },
    });
    return NextResponse.json({ success: true, ...summary });
  } catch (error) {
    console.error("Notification cron failed:", error);
    return NextResponse.json(
      { success: false, message: "Gagal memproses antrean notifikasi." },
      { status: 500 },
    );
  }
}
