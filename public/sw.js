/* TASK DEAL — Service Worker
 * Estrategia conservadora pensada para una app con datos vivos:
 * - App shell (JS/CSS/fuentes): cache-first con actualización en segundo
 *   plano (stale-while-revalidate). El vidrio y la app abren instantáneo
 *   offline; la nueva versión entra en la siguiente visita.
 * - Páginas y API: network-first. Nada de datos de cuenta en caché más
 *   allá de la respuesta ya recibida; si no hay red, se muestra el shell.
 * - Nunca se cachea Supabase (auth/datos).
 */
const VERSION = "taskdeal-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;

const PRECACHE = ["/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !k.startsWith(VERSION))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Mismo origen únicamente; nada de Supabase/terceros.
  if (url.origin !== self.location.origin) return;

  // Assets inmutables del build: cache-first (stale-while-revalidate).
  const isAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icon-") ||
    /\.(?:css|js|woff2?|png|svg|webp|jpg|jpeg|gif)$/.test(url.pathname);

  if (isAsset) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached ?? network;
      }),
    );
    return;
  }

  // Navegación y demás: network-first; offline → shell precacheado no hace
  // falta aquí (las páginas requieren sesión); simplemente se deja pasar el
  // fallo para que el navegador muestre su página offline.
});
