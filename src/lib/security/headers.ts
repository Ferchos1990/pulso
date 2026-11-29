// Cabeceras de seguridad de todas las respuestas (docs/04 · Otras medidas).
// Se usan en next.config.ts. Funciones puras para poder probarlas con Vitest.

/** Teselas, estilos, fuentes y sprites del mapa de actividades (MapLibre + OpenFreeMap). */
export const MAP_TILES_ORIGIN = "https://tiles.openfreemap.org";

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Content-Security-Policy.
 * - script-src necesita 'unsafe-inline' porque Next.js inserta scripts en línea para hidratar
 *   la página (usar nonces obligaría a renderizar todo de forma dinámica). 'unsafe-eval' solo en
 *   desarrollo (recarga en caliente).
 * - style-src 'unsafe-inline': MapLibre y Recharts usan estilos en línea.
 * - connect-src: Supabase (HTTPS y websockets) y las teselas del mapa.
 * - worker-src: el service worker y el worker de MapLibre (/maplibre/…), más blob: por compatibilidad.
 */
export function contentSecurityPolicy({ supabaseUrl, dev }: { supabaseUrl?: string; dev: boolean }): string {
  const supabase = originOf(supabaseUrl);
  const supabaseSources = supabase
    ? [supabase, supabase.replace(/^https:/, "wss:")]
    : ["https://*.supabase.co", "wss://*.supabase.co"];

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", MAP_TILES_ORIGIN],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...supabaseSources, MAP_TILES_ORIGIN, ...(dev ? ["ws:"] : [])],
    "worker-src": ["'self'", "blob:"],
    "child-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (!dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

/**
 * Permissions-Policy: geolocalización y pantalla encendida solo para Pulso (grabar actividades y
 * entrenar); cámara solo para Pulso (escáner de códigos de barras de Comida, tanda 4: la imagen
 * se procesa en el teléfono). Micrófono, pagos, etc. desactivados.
 *
 * La CSP no necesita cambios para el escáner: ZXing va empaquetado con la app ('self') y la
 * consulta a Open Food Facts la hace el servidor (server action), no el navegador.
 */
export const PERMISSIONS_POLICY = [
  "geolocation=(self)",
  "screen-wake-lock=(self)",
  "camera=(self)",
  "microphone=()",
  "payment=()",
  "usb=()",
  "serial=()",
  "bluetooth=()",
  "midi=()",
  "magnetometer=()",
  "gyroscope=()",
  "accelerometer=()",
  "display-capture=()",
  "browsing-topics=()",
].join(", ");

export function securityHeaders({ supabaseUrl, dev }: { supabaseUrl?: string; dev: boolean }) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ supabaseUrl, dev }) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
  ];
}
