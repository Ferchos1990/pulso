"use client";

import { useEffect } from "react";

/** Registra el service worker (public/sw.js) solo en producción. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sin service worker la app funciona igual (solo sin página offline).
    });
  }, []);
  return null;
}
