"use client";

import { useEffect } from "react";
import { OFFLINE_PAGES, OFFLINE_PAGES_CACHE, STATIC_CACHE } from "@/sw/rules";

const EVERY_MS = 10 * 60_000;
let lastRun = 0;

/**
 * Guarda en el teléfono una copia de Entrenar y de la sesión (y sus archivos JS/CSS) para poder
 * empezar, anotar y terminar un entreno sin cobertura (tanda 4). Se renueva al abrir la app y al
 * volver a ella (como mucho cada 10 minutos). El service worker solo la usa si no hay red.
 *
 * Privacidad: la copia contiene las rutinas y la referencia «Anterior» (kg × reps), es decir,
 * lo que ya muestra Entrenar. Se borra al cerrar sesión (ClearOfflineCache) y no incluye comidas,
 * peso ni medidas.
 */
export function OfflineWorkoutCache() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("caches" in window) || !("serviceWorker" in navigator)) return;
    const run = () => {
      if (navigator.onLine === false || Date.now() - lastRun < EVERY_MS) return;
      lastRun = Date.now();
      void refreshOfflinePages();
    };
    const onVisible = () => document.visibilityState === "visible" && run();
    // Después de pintar la pantalla, para no competir con ella.
    const id = window.setTimeout(run, 4000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}

const ASSET_RE = /\/_next\/static\/[A-Za-z0-9_\-./~%]+?\.(?:js|css|woff2)/g;

async function refreshOfflinePages() {
  try {
    const pages = await caches.open(OFFLINE_PAGES_CACHE);
    const assets = new Set<string>();
    for (const path of OFFLINE_PAGES) {
      const res = await fetch(path, { credentials: "same-origin", cache: "no-store", redirect: "manual" });
      // Solo páginas buenas: sin sesión el proxy redirige a /login y eso no se guarda.
      if (!res.ok || res.type === "opaqueredirect" || !(res.headers.get("content-type") ?? "").includes("text/html")) continue;
      const html = await res.clone().text();
      for (const m of html.matchAll(ASSET_RE)) assets.add(m[0]);
      await pages.put(path, res);
    }
    if (assets.size) {
      const statics = await caches.open(STATIC_CACHE);
      for (const a of assets) {
        if (!(await statics.match(a))) await statics.add(a).catch(() => {});
      }
    }
  } catch {
    // Sin espacio o sin red: se intentará la próxima vez.
  }
}

/** Al llegar a las pantallas de acceso (sesión cerrada) se borra la copia de Entrenar. */
export function ClearOfflineCache() {
  useEffect(() => {
    if ("caches" in window) void caches.delete(OFFLINE_PAGES_CACHE).catch(() => {});
  }, []);
  return null;
}
