import "server-only";
import { redirect } from "next/navigation";
import { createClient, createSessionClient } from "@/lib/supabase/server";

/**
 * Usuario de la sesión actual (JWT validado). Sin sesión redirige a /login.
 * Úsalo dentro de un <Suspense>: lee cookies en cada petición.
 */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  return { supabase, userId: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
}

/**
 * Para funciones `"use cache: private"` (precarga de pestañas): no redirige; devuelve null sin
 * sesión y quien la llama redirige fuera de la caché. El proxy ya manda a /login sin sesión.
 */
export async function getSessionUser() {
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}

/** Como requireUser() pero apta para `"use cache: private"` (sin connection()). Sin sesión → /login. */
export async function requireSessionUser() {
  const session = await getSessionUser();
  if (!session) redirect("/login");
  return session;
}
