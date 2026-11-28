import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente con la clave SECRETA de Supabase (sb_secret_..., guardada en
 * SUPABASE_SERVICE_ROLE_KEY). Se salta RLS, así que:
 *  - solo se importa desde route handlers de servidor que ya han verificado
 *    la sesión del usuario (hoy: /api/cuenta/borrar);
 *  - nunca desde Client Components ni server actions de usuario.
 * `server-only` hace fallar la compilación si alguien lo importa en el navegador.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secretKey) {
    throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en el entorno del servidor");
  }
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
