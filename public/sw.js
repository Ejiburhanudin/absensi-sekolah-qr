const CACHE_NAME = "scanner-shell-v2";
const PRECACHE_URLS = [
  "/scanner.webmanifest",
  "/attendance-icon.svg",
  "/attendance-icon-192.png",
  "/attendance-icon-512.png",
  "/zxing_reader.wasm",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                name.startsWith("scanner-shell-") && name !== CACHE_NAME,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_SCANNER_SHELL") return;

  event.waitUntil(
    fetch("/scanner", { cache: "no-store", credentials: "include" })
      .then(async (response) => {
        const responseUrl = new URL(response.url);
        if (
          !response.ok ||
          responseUrl.origin !== self.location.origin ||
          responseUrl.pathname !== "/scanner" ||
          !response.headers.get("content-type")?.includes("text/html")
        ) {
          throw new Error("Respons shell scanner tidak valid.");
        }

        const cache = await caches.open(CACHE_NAME);
        await cache.put("/scanner", response);
        event.source?.postMessage({ type: "SCANNER_SHELL_CACHED" });
      })
      .catch((error) => {
        event.source?.postMessage({
          type: "SCANNER_SHELL_CACHE_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "Shell scanner belum dapat disimpan.",
        });
      }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method === "GET" &&
    request.mode === "navigate" &&
    url.origin === self.location.origin &&
    url.pathname === "/scanner"
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetch(request);
          const responseUrl = new URL(response.url);
          if (
            response.ok &&
            responseUrl.origin === self.location.origin &&
            responseUrl.pathname === "/scanner" &&
            response.headers.get("content-type")?.includes("text/html")
          ) {
            await cache.put("/scanner", response.clone());
          }
          return response;
        } catch {
          const cachedShell = await cache.match("/scanner");
          if (cachedShell) return cachedShell;
          return new Response("Scanner belum tersimpan untuk penggunaan offline.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !(
      url.pathname.startsWith("/_next/static/") ||
      url.pathname === "/scanner.webmanifest" ||
      url.pathname === "/zxing_reader.wasm" ||
      url.pathname.startsWith("/attendance-icon")
    )
  ) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cachedResponse = await cache.match(request);
      if (cachedResponse) return cachedResponse;

      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }),
  );
});
