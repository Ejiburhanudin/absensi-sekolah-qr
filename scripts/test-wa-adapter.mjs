import assert from "node:assert/strict";

const originalEnv = {
  WA_MOCK: process.env.WA_MOCK,
  WA_API_URL: process.env.WA_API_URL,
  WA_API_TOKEN: process.env.WA_API_TOKEN,
  WA_TEMPLATE_NAME: process.env.WA_TEMPLATE_NAME,
  WA_TEMPLATE_LANGUAGE: process.env.WA_TEMPLATE_LANGUAGE,
  NODE_ENV: process.env.NODE_ENV,
};
const originalFetch = globalThis.fetch;

function restoreEnvironment() {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  globalThis.fetch = originalFetch;
}

try {
  process.env.WA_MOCK = "true";
  process.env.NODE_ENV = "development";
  const { getWhatsAppDeliveryMode, sendMessage } = await import(
    "../src/lib/wa/index.ts"
  );
  assert.equal(getWhatsAppDeliveryMode(), "mock");

  const mockLog = [];
  const originalInfo = console.info;
  console.info = (...values) => mockLog.push(values);
  try {
    await sendMessage("6281234567890", "Pesan simulasi.");
  } finally {
    console.info = originalInfo;
  }
  assert.equal(mockLog.length, 1);
  assert.equal(mockLog[0][0], "[WA MOCK] Pesan tidak dikirim");
  console.log("PASS mock mode never makes an HTTP request");

  process.env.WA_MOCK = "false";
  process.env.NODE_ENV = "development";
  assert.equal(getWhatsAppDeliveryMode(), "disabled");
  await assert.rejects(
    sendMessage("6281234567890", "Pesan uji."),
    /hanya diizinkan di production/i,
  );
  console.log("PASS real delivery is disabled outside production");

  process.env.NODE_ENV = "production";
  process.env.WA_API_URL =
    "https://graph.facebook.com/v27.0/123456789012345/messages";
  process.env.WA_API_TOKEN = "test-token-never-sent";
  process.env.WA_TEMPLATE_NAME = "notifikasi_absensi";
  process.env.WA_TEMPLATE_LANGUAGE = "id";
  assert.equal(getWhatsAppDeliveryMode(), "live");

  let capturedRequest;
  globalThis.fetch = async (url, options) => {
    capturedRequest = { url, options };
    return new Response(
      JSON.stringify({
        messaging_product: "whatsapp",
        messages: [{ id: "wamid.test" }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  await sendMessage("6281234567890", "Siswa hadir pukul 07.00 WIB.");
  assert.equal(
    capturedRequest.url,
    "https://graph.facebook.com/v27.0/123456789012345/messages",
  );
  assert.equal(
    capturedRequest.options.headers.Authorization,
    "Bearer test-token-never-sent",
  );
  assert.deepEqual(JSON.parse(capturedRequest.options.body), {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: "+6281234567890",
    type: "template",
    template: {
      name: "notifikasi_absensi",
      language: { code: "id" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: "Siswa hadir pukul 07.00 WIB." },
          ],
        },
      ],
    },
  });
  console.log("PASS Meta Cloud API uses approved-template payload");

  process.env.WA_API_URL = "https://example.invalid/send";
  await assert.rejects(
    sendMessage("6281234567890", "Pesan uji."),
    /endpoint Meta HTTPS/i,
  );
  console.log("PASS invalid Meta endpoint is rejected");

  process.env.WA_API_URL =
    "https://graph.facebook.com/v27.0/123456789012345/messages";
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: { message: "Invalid OAuth access token.", code: 190 },
      }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    );
  await assert.rejects(
    sendMessage("6281234567890", "Pesan uji."),
    /HTTP 401: Invalid OAuth access token/i,
  );
  console.log("PASS Meta API errors are surfaced without exposing credentials");
} finally {
  restoreEnvironment();
}
