export interface WhatsAppAdapter {
  sendMessage(phone: string, text: string): Promise<void>;
}

export type WhatsAppDeliveryMode = "mock" | "live" | "disabled";

export function getWhatsAppDeliveryMode(): WhatsAppDeliveryMode {
  if (process.env.WA_MOCK === "true") return "mock";
  if (process.env.WA_MOCK === "false" && process.env.NODE_ENV === "production") {
    return "live";
  }
  return "disabled";
}

class MockWhatsAppAdapter implements WhatsAppAdapter {
  async sendMessage(phone: string, text: string): Promise<void> {
    const safeText = text.replace(
      /(\/p\/)[A-Za-z0-9_-]{43}(?=$|[\s?#])/g,
      "$1[TOKEN]",
    );
    console.info("[WA MOCK] Pesan tidak dikirim", {
      phone,
      text: safeText,
    });
  }
}

class HttpWhatsAppAdapter implements WhatsAppAdapter {
  async sendMessage(phone: string, text: string): Promise<void> {
    const rawUrl = process.env.WA_API_URL;
    const token = process.env.WA_API_TOKEN;
    const templateName = process.env.WA_TEMPLATE_NAME;
    const templateLanguage = process.env.WA_TEMPLATE_LANGUAGE || "id";
    if (!rawUrl || !token || !templateName) {
      throw new Error(
        "WA_API_URL, WA_API_TOKEN, dan WA_TEMPLATE_NAME wajib dikonfigurasi.",
      );
    }

    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new Error("WA_API_URL bukan URL yang valid.");
    }

    if (
      url.protocol !== "https:" ||
      url.hostname !== "graph.facebook.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/v\d+\.\d+\/\d+\/messages$/.test(url.pathname)
    ) {
      throw new Error(
        "WA_API_URL harus memakai endpoint Meta HTTPS /v{versi}/{phone-number-id}/messages.",
      );
    }
    if (!/^[a-z0-9_]{1,512}$/.test(templateName)) {
      throw new Error("WA_TEMPLATE_NAME tidak valid.");
    }
    if (!/^[a-z]{2}(?:_[A-Z]{2})?$/.test(templateLanguage)) {
      throw new Error("WA_TEMPLATE_LANGUAGE tidak valid.");
    }
    if (!text.trim() || text.length > 1024) {
      throw new Error("Isi pesan template harus berisi 1-1024 karakter.");
    }

    let response: Response;
    try {
      response = await fetch(url.toString(), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone.startsWith("+") ? phone : `+${phone}`,
          type: "template",
          template: {
            name: templateName,
            language: { code: templateLanguage },
            components: [
              {
                type: "body",
                parameters: [{ type: "text", text }],
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new Error("Permintaan ke gateway WhatsApp melewati batas waktu.");
      }
      throw new Error("Tidak dapat terhubung ke gateway WhatsApp.");
    }

    if (!response.ok) {
      let detail = "";
      try {
        const body: unknown = await response.json();
        if (
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof body.error === "object" &&
          body.error !== null &&
          "message" in body.error &&
          typeof body.error.message === "string"
        ) {
          detail = body.error.message.slice(0, 500);
        }
      } catch {
        detail = "";
      }

      throw new Error(
        `Meta WhatsApp API HTTP ${response.status}${detail ? `: ${detail}` : "."}`,
      );
    }
  }
}

export async function sendMessage(phone: string, text: string): Promise<void> {
  const mode = getWhatsAppDeliveryMode();
  if (mode === "mock") {
    return new MockWhatsAppAdapter().sendMessage(phone, text);
  }
  if (mode !== "live") {
    throw new Error(
      "Pengiriman nyata hanya diizinkan di production dengan WA_MOCK=false; gunakan WA_MOCK=true untuk mock.",
    );
  }

  return new HttpWhatsAppAdapter().sendMessage(phone, text);
}
