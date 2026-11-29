/**
 * Rutas del propio dominio que el service worker puede guardar en caché.
 * Solo recursos estáticos sin datos personales: nada de páginas, RSC, /api ni /auth.
 */
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/splash/", "/maplibre/"];

export const STATIC_CACHE = "pulso-static";

export function isStaticAsset(pathname: string): boolean {
  return STATIC_PREFIXES.some((p) => pathname.startsWith(p));
}

/**
 * Excepción (tanda 4, entreno sin cobertura): Entrenar y la sesión se guardan para poder
 * entrenar sin conexión. Solo se sirven desde la caché si la red falla; se borran al cerrar
 * sesión. No incluyen comidas, peso ni medidas.
 */
export const OFFLINE_PAGES = ["/entrenar", "/entrenar/sesion"] as const;
export const OFFLINE_PAGES_CACHE = "pulso-entreno";

export function isOfflinePage(pathname: string): boolean {
  return (OFFLINE_PAGES as readonly string[]).includes(pathname.replace(/\/$/, "") || "/");
}
