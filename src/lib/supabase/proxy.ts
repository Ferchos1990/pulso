import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv, hasSupabaseEnv } from "./env";

/**
 * Refresca la sesión de Supabase en cada petición y copia las cookies
 * actualizadas en la respuesta. Las redirecciones por sesión llegan en H1.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Sin .env.local (p. ej. en tests de la interfaz) dejamos pasar la petición.
  if (!hasSupabaseEnv()) return response;

  const { url, anonKey } = getSupabaseEnv();
  const supabase = createServerClient(url, anonKey, {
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
  await supabase.auth.getClaims();

  return response;
}
