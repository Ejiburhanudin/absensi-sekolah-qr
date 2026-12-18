import type { NotificationStatus, NotificationType } from "@/types/database";

export interface PendingNotification {
  id: string;
  student_id: string;
  type: NotificationType;
  message: string;
  attempts: number;
}

export interface NotificationRecipient {
  parent_phone: string | null;
  wa_opt_in: boolean;
}

export interface NotificationQueueRepository {
  listPending(limit: number): Promise<PendingNotification[]>;
  findRecipient(studentId: string): Promise<NotificationRecipient | null>;
  update(
    id: string,
    values: {
      status?: NotificationStatus;
      attempts?: number;
      last_error?: string | null;
      sent_at?: string | null;
    },
  ): Promise<void>;
}

export interface NotificationSender {
  sendMessage(phone: string, text: string): Promise<void>;
}

export interface QueueProcessingDependencies {
  repository: NotificationQueueRepository;
  sender: NotificationSender;
  prepareMessage?: (notification: PendingNotification) => Promise<string>;
  wait?: (milliseconds: number) => Promise<void>;
  random?: () => number;
  now?: () => string;
}

export interface QueueProcessingSummary {
  processed: number;
  sent: number;
  failed: number;
}

const MAX_ATTEMPTS = 3;
const MAX_BATCH_SIZE = 20;

export function normalizeIndonesianPhone(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  if (digits.startsWith("8")) digits = `62${digits}`;

  if (!/^628\d{8,12}$/.test(digits)) {
    throw new Error(
      "Nomor WhatsApp harus berupa nomor ponsel Indonesia yang valid.",
    );
  }

  return digits;
}

function errorMessage(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "Kesalahan tidak diketahui.";
  return message.slice(0, 1000);
}

export async function processPendingNotifications({
  repository,
  sender,
  prepareMessage,
  wait = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
  random = Math.random,
  now = () => new Date().toISOString(),
}: QueueProcessingDependencies): Promise<QueueProcessingSummary> {
  const notifications = await repository.listPending(MAX_BATCH_SIZE);
  const summary: QueueProcessingSummary = {
    processed: 0,
    sent: 0,
    failed: 0,
  };

  for (const [index, notification] of notifications.entries()) {
    summary.processed += 1;
    const recipient = await repository.findRecipient(notification.student_id);
    if (!recipient?.wa_opt_in) {
      await repository.update(notification.id, {
        status: "failed",
        last_error: "Siswa tidak mengizinkan notifikasi WhatsApp.",
      });
      summary.failed += 1;
    } else if (notification.attempts >= MAX_ATTEMPTS) {
      await repository.update(notification.id, {
        status: "failed",
        attempts: MAX_ATTEMPTS,
        last_error: "Batas tiga percobaan pengiriman telah tercapai.",
      });
      summary.failed += 1;
    } else {
      try {
        const phone = normalizeIndonesianPhone(recipient.parent_phone || "");
        const message = prepareMessage
          ? await prepareMessage(notification)
          : notification.message;
        let attempts = Math.max(0, notification.attempts);
        let sent = false;

        while (attempts < MAX_ATTEMPTS && !sent) {
          attempts += 1;
          let sendFailed = false;
          let lastError = "";
          try {
            await sender.sendMessage(phone, message);
          } catch (error) {
            sendFailed = true;
            lastError = errorMessage(error);
          }

          if (sendFailed) {
            const exhausted = attempts >= MAX_ATTEMPTS;
            await repository.update(notification.id, {
              status: exhausted ? "failed" : "pending",
              attempts,
              last_error: lastError,
            });
            if (exhausted) {
              summary.failed += 1;
            } else {
              await wait(1000 * 2 ** (attempts - 1));
            }
          } else {
            await repository.update(notification.id, {
              status: "sent",
              attempts,
              last_error: null,
              sent_at: now(),
            });
            summary.sent += 1;
            sent = true;
          }
        }
      } catch (error) {
        await repository.update(notification.id, {
          status: "failed",
          last_error: errorMessage(error),
        });
        summary.failed += 1;
      }
    }

    if (index < notifications.length - 1) {
      const boundedRandom = Math.max(0, Math.min(0.999999, random()));
      await wait(1000 + Math.floor(boundedRandom * 1001));
    }
  }

  return summary;
}
