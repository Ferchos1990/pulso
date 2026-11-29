import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente SIN sesión (rol anon) para datos públicos de referencia: solo puede leer el catálogo
 * base de alimentos y ejercicios (migración 0009). Se usa dentro de funciones `"use cache"`,
 * que no pueden leer cookies. Nunca lo uses para datos de usuario.
 */
export function createPublicClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
