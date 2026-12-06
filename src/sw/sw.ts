/// <reference lib="webworker" />
// Service worker de Pulso (Serwist). Se compila con scripts/build-sw.mjs a public/sw.js.
//
// Privacidad (docs/02 · PWA, CLAUDE.md regla 7): se guardan en caché recursos estáticos sin datos
// personales (JS/CSS con hash, fuentes, iconos, worker del mapa) y la página sin conexión.
// Única excepción (tanda 4, entreno sin cobertura): una copia de /entrenar y /entrenar/sesion
// (rutinas y referencia «Anterior»), que la propia app guarda en la caché `pulso-entreno` y que
// solo se usa cuando la red falla; se borra al cerrar sesión. El resto de páginas, los datos de
// las pantallas (RSC), las server actions, Supabase y los mapas van siempre a la red.
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist } from "serwist";
import { isOfflinePage, isStaticAsset, OFFLINE_PAGES_CACHE, STATIC_CACHE } from "./rules";

declare const __SW_VERSION__: string;

const OFFLINE_URL = "/offline";
/** Con cobertura muy mala, a partir de aquí se usa la copia guardada. */
const NETWORK_TIMEOUT_MS = 8000;

const serwist: Serwist = new Serwist({
  precacheEntries: [
    { url: OFFLINE_URL, revision: __SW_VERSION__ },
    { url: "/icons/icon-192.png", revision: __SW_VERSION__ },
  ],
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  disableDevLogs: true,
  runtimeCaching: [
    {
      matcher: ({ request, url, sameOrigin }) => sameOrigin && request.method === "GET" && isStaticAsset(url.pathname),
      handler: new CacheFirst({
        cacheName: STATIC_CACHE,
        plugins: [new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 })],
      }),
    },
    {
      // Entrenar sin cobertura: primero la red; si falla o tarda, la copia guardada.
      matcher: ({ request, url, sameOrigin }) => sameOrigin && request.mode === "navigate" && isOfflinePage(url.pathname),
      handler: async ({ request, url }): Promise<Response> => {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
          try {
            return await fetch(request, { signal: ctrl.signal });
          } finally {
            clearTimeout(timer);
          }
        } catch {
          const cache = await caches.open(OFFLINE_PAGES_CACHE);
          const copy = await cache.match(url.pathname.replace(/\/$/, ""));
          if (copy) return copy;
          return (await serwist.matchPrecache(OFFLINE_URL)) ?? Response.error();
        }
      },
    },
    {
      // Resto de la navegación: siempre a la red; sin conexión, la página /offline.
      matcher: ({ request }) => request.mode === "navigate",
      handler: new NetworkOnly(),
    },
  ],
  fallbacks: {
    entries: [{ url: OFFLINE_URL, matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();

// ─────────────────────────────────────────────
// Notificaciones push de metas (tanda 6)
// El servidor envía {title, body, url, tag}; el texto es genérico (sin valores de salud).
// ─────────────────────────────────────────────
declare const self: ServiceWorkerGlobalScope;

type PushPayload = { title?: string; body?: string; url?: string; tag?: string };

self.addEventListener("push", (event) => {
  let data: PushPayload = {};
  try {
    data = (event.data?.json() as PushPayload) ?? {};
  } catch {
    data = { body: event.data?.text() };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/metas";
  event.waitUntil(
    self.registration.showNotification(data.title || "Pulso", {
      body: data.body || "Tienes novedades en tus metas.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || "pulso",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | null)?.url ?? "/metas";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin) {
          await w.focus();
          await w.navigate(url).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
