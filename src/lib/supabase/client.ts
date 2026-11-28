import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente de Supabase para Client Components (navegador).
 * Usa la clave pública (publishable, en NEXT_PUBLIC_SUPABASE_ANON_KEY) + la sesión del usuario: Postgres aplica RLS.
 */
export function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient<Database>(url, anonKey);
}
