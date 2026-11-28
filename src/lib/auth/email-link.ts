import "server-only";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validation/auth";

const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Procesa los enlaces de los emails de Supabase (confirmación, enlace mágico, recuperación).
 * - Formato recomendado: ?token_hash=...&type=... (funciona aunque abras el email en otro navegador).
 * - Formato por defecto de Supabase: ?code=... (solo funciona en el mismo navegador).
 */
export async function handleEmailLink(request: NextRequest, defaultNext: string) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const code = searchParams.get("code");
  const type = OTP_TYPES.find((t) => t === rawType);

  const supabase = await createClient();
  let ok = false;
  if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  const target = request.nextUrl.clone();
  target.search = "";
  if (!ok) {
    target.pathname = "/login";
    target.searchParams.set("aviso", "enlace-caducado");
  } else if (type === "recovery") {
    target.pathname = "/nueva-contrasena";
  } else {
    target.pathname = safeNextPath(searchParams.get("next"), defaultNext);
  }
  return NextResponse.redirect(target);
}
