/** Pantallas para quien NO ha iniciado sesión: con sesión se redirige a /hoy. */
const GUEST_ONLY = ["/login", "/registro", "/recuperar", "/verifica-tu-email"];

/** Rutas accesibles sin sesión (además de las de GUEST_ONLY). */
const PUBLIC_PREFIXES = ["/auth", "/legal", "/api"];
const PUBLIC_EXACT = ["/manifest.webmanifest", "/robots.txt", "/sitemap.xml", "/offline", "/sw.js"];

function matches(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY.some((p) => matches(pathname, p));
}

/**
 * true si la ruta se puede ver sin sesión. Las rutas /api se protegen ellas
 * mismas (responden 401 en vez de redirigir a /login).
 */
export function isPublicPath(pathname: string): boolean {
  return (
    isGuestOnlyPath(pathname) ||
    PUBLIC_EXACT.includes(pathname) ||
    PUBLIC_PREFIXES.some((p) => matches(pathname, p))
  );
}

export type RouteDecision = { redirect: string } | { redirect: null };

/** Decide adónde ir según la ruta y si hay sesión. */
export function decideRoute(pathname: string, hasSession: boolean): RouteDecision {
  if (!hasSession && !isPublicPath(pathname)) return { redirect: "/login" };
  if (hasSession && isGuestOnlyPath(pathname)) return { redirect: "/hoy" };
  return { redirect: null };
}
