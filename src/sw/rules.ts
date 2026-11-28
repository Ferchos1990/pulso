/**
 * Rutas del propio dominio que el service worker puede guardar en caché.
 * Solo recursos estáticos sin datos personales: nada de páginas, RSC, /api ni /auth.
 */
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/splash/", "/maplibre/"];

export function isStaticAsset(pathname: string): boolean {
  return STATIC_PREFIXES.some((p) => pathname.startsWith(p));
}
