/// <reference lib="webworker" />
// Service worker de Pulso (Serwist). Se compila con scripts/build-sw.mjs a public/sw.js.
//
// Privacidad (docs/02 · PWA, CLAUDE.md regla 7): SOLO se guardan en caché recursos estáticos
// sin datos personales (JS/CSS con hash, fuentes, iconos, worker del mapa) y la página sin
// conexión. Las páginas, los datos de las pantallas (RSC), las server actions, Supabase y los
// mapas NO se guardan nunca: siempre van a la red.
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist } from "serwist";
import { isStaticAsset } from "./rules";

declare const __SW_VERSION__: string;

const OFFLINE_URL = "/offline";

const serwist = new Serwist({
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
        cacheName: "pulso-static",
        plugins: [new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 })],
      }),
    },
    {
      // Navegación entre pantallas: siempre a la red; sin conexión, la página /offline.
      matcher: ({ request }) => request.mode === "navigate",
      handler: new NetworkOnly(),
    },
  ],
  fallbacks: {
    entries: [{ url: OFFLINE_URL, matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
