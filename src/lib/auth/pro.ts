import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export async function getProProfile(supabase: Supabase, userId: string) {
  const { data } = await supabase
    .from("professional_profiles")
    .select("kind, license_number, qualifications, business_name, dpa_accepted_at, dpa_version")
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

/** ¿Tiene el usuario una app de autenticación (TOTP) ya verificada? */
export async function hasVerifiedTotp(supabase: Supabase): Promise<boolean> {
  const { data } = await supabase.auth.mfa.listFactors();
  return (data?.totp ?? []).length > 0;
}

/**
 * Sesión del modo profesional (docs/04 · MFA):
 * - sin sesión → /login
 * - sin alta profesional → /ajustes/profesional
 * - sin app de autenticación → /pro/seguridad (alta obligatoria de TOTP)
 * - con TOTP pero sesión aal1 → /pro/verificar (código de 6 dígitos)
 * La base de datos lo vuelve a exigir: pro_can() y create_invitation() piden aal2.
 */
export async function requireProSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const userId = claims.sub;

  const profile = await getProProfile(supabase, userId);
  if (!profile) redirect("/ajustes/profesional");

  if (claims.aal !== "aal2") {
    redirect((await hasVerifiedTotp(supabase)) ? "/pro/verificar" : "/pro/seguridad");
  }
  return { supabase, userId, profile };
}

/** Para las pantallas de MFA: exige sesión y alta profesional, pero no aal2. */
export async function requireProProfile() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const profile = await getProProfile(supabase, claims.sub);
  if (!profile) redirect("/ajustes/profesional");
  return { supabase, userId: claims.sub, aal: claims.aal === "aal2" ? "aal2" : "aal1", profile } as const;
}
