import { describe, expect, it } from "vitest";
import { isOfflinePage, isStaticAsset } from "./rules";

describe("isStaticAsset", () => {
  it("guarda en caché JS/CSS con hash, iconos, pantallas de arranque y el worker del mapa", () => {
    for (const p of [
      "/_next/static/chunks/app.js",
      "/_next/static/media/barlow.woff2",
      "/icons/icon-192.png",
      "/splash/splash-1179x2556.png",
      "/maplibre/maplibre-gl-worker.mjs",
    ]) {
      expect(isStaticAsset(p)).toBe(true);
    }
  });

  it("nunca guarda páginas, datos ni rutas de la API (datos de salud)", () => {
    for (const p of ["/hoy", "/cuerpo", "/comida", "/api/cuenta/borrar", "/auth/confirm", "/pro/clientes/1", "/_next/image", "/offline", "/"]) {
      expect(isStaticAsset(p)).toBe(false);
    }
  });
});

describe("isOfflinePage", () => {
  it("solo Entrenar y la sesión se pueden abrir sin conexión", () => {
    expect(isOfflinePage("/entrenar")).toBe(true);
    expect(isOfflinePage("/entrenar/sesion")).toBe(true);
    expect(isOfflinePage("/entrenar/sesion/")).toBe(true);
    for (const p of ["/hoy", "/comida", "/cuerpo", "/entrenar/informes", "/entrenar/historial/1", "/pro"]) {
      expect(isOfflinePage(p)).toBe(false);
    }
  });
});
