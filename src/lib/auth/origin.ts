import "server-only";
import { headers } from "next/headers";

/**
 * URL base de la app para los enlaces de los emails (local, preview de Vercel o producción).
 * Supabase solo acepta las URLs que estén en su lista de "Redirect URLs".
 */
export async function getAppOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}
