import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseConnectSources = (() => {
  if (!supabaseUrl) {
    return ["https://*.supabase.co", "wss://*.supabase.co"];
  }
  try {
    const origin = new URL(supabaseUrl).origin;
    const websocketOrigin = origin.replace(/^http/, "ws");
    return [origin, websocketOrigin];
  } catch {
    return ["https://*.supabase.co", "wss://*.supabase.co"];
  }
})();

const developmentMediaSources =
  process.env.NODE_ENV === "development"
    ? " http: http://localhost:* http://127.0.0.1:*"
    : "";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  // 'wasm-unsafe-eval' wajib agar ZXing WebAssembly (pembaca QR) bisa jalan
  // di production. Ini hanya mengizinkan WebAssembly, bukan eval() JavaScript.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseConnectSources.join(" ")}`,
  "worker-src 'self' blob:",
  `media-src 'self' data: blob: mediastream:${developmentMediaSources}`,
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  ...(process.env.NODE_ENV === "production"
    ? ["upgrade-insecure-requests"]
    : []),
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(self), fullscreen=(self), geolocation=(), microphone=(), wake-lock=(self)",
          },
        ],
      },
      {
        source: "/p/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, nosnippet",
          },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Cache-Control",
            value: "private, no-store, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;