import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideRoute } from "@/lib/auth/routes";
import { getSupabaseEnv, hasSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Refresca la sesión de Supabase en cada petición y redirige:
 * sin sesión → /login; con sesión, login/registro → /hoy.
 * Es una comprobación "optimista": los permisos reales están en la base de datos (RLS).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Sin .env (p. ej. en tests de la interfaz sin Supabase) dejamos pasar la petición.
  if (!hasSupabaseEnv()) return response;

  // Si Supabase cae en la Site URL en vez de en /auth/confirm (URL de redirección
  // no permitida), reenviamos el enlace del email a donde toca.
  const { pathname, searchParams } = request.nextUrl;
  if (searchParams.has("token_hash") && !pathname.startsWith("/auth/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirm";
    return NextResponse.redirect(url);
  }

  const { url, anonKey } = getSupabaseEnv();
  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Cabeceras anti-caché para que un CDN nunca sirva la sesión de otro usuario.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // No pongas código entre createServerClient y getClaims():
  // getClaims() valida el JWT y, si ha caducado, lo renueva.
  const { data } = await supabase.auth.getClaims();
  const hasSession = Boolean(data?.claims?.sub);

  const decision = decideRoute(pathname, hasSession);
  if (decision.redirect) {
    const target = request.nextUrl.clone();
    target.pathname = decision.redirect;
    target.search = "";
    const redirect = NextResponse.redirect(target);
    // Conserva las cookies de sesión renovadas y las cabeceras anti-caché.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    response.headers.forEach((value, key) => {
      if (key.toLowerCase().startsWith("cache-control") || key.toLowerCase() === "expires" || key.toLowerCase() === "pragma") {
        redirect.headers.set(key, value);
      }
    });
    return redirect;
  }

  return response;
}
