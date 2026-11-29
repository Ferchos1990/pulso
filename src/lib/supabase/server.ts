import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente de Supabase para Server Components, server actions y route handlers.
 * Crea uno nuevo en cada petición (nunca lo guardes en una variable global).
 */
export async function createClient() {
  // Con Cache Components, la sesión solo se lee en una petición real del usuario
  // (nunca al prerenderizar ni en prefetch): el cliente de Supabase usa la hora actual.
  await connection();
  return createSessionClient();
}

/**
 * Igual que createClient() pero sin connection(), para usarlo dentro de funciones
 * `"use cache: private"`: su resultado se guarda SOLO en la memoria del navegador de ese
 * usuario (nunca en una caché compartida del servidor) y permite precargar las pestañas.
 */
export async function createSessionClient() {
  const { url, anonKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Desde un Server Component no se pueden escribir cookies.
          // No pasa nada: el proxy (src/proxy.ts) ya refresca la sesión.
        }
      },
    },
  });
}
