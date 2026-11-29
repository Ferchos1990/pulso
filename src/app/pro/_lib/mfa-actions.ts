"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getProProfile } from "@/lib/auth/pro";
import { isWrongCode, mfaErrorCode, mfaErrorMessage, uniqueFactorName, type MfaErrorLike } from "@/lib/auth/mfa-errors";
import { createClient } from "@/lib/supabase/server";
import { mfaCodeSchema } from "@/lib/validation/linking";

/*
 * Alta y verificación de la app de autenticación (TOTP) desde el servidor.
 *
 * Antes se hacía desde el navegador; era el único sitio de la app que hablaba con Supabase
 * directamente desde el teléfono, así que dependía de la CSP y de la sesión del navegador.
 * Desde el servidor usa la misma sesión (cookies) que el resto de Pulso y, al verificar,
 * Supabase devuelve la sesión aal2 que guardamos en las cookies.
 *
 * Solo se registra en el log el código técnico del error (nunca datos de salud ni el secreto).
 */

export type EnrollResult =
  | { ok: true; factorId: string; qr: string; secret: string; uri: string }
  | { ok: false; error: string };
export type VerifyResult = { ok: true } | { ok: false; error: string; field?: boolean };

const NO_SESSION = "Tu sesión ha caducado. Sal de Pulso y vuelve a entrar.";

function logCode(step: string, e: MfaErrorLike) {
  console.error(`[mfa] ${step} falló: ${mfaErrorCode(e)}`);
}

async function proClient() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const profile = await getProProfile(supabase, data.user.id);
  if (!profile) return null;
  return { supabase, user: data.user };
}

export async function startTotpEnrollment(): Promise<EnrollResult> {
  const ctx = await proClient();
  if (!ctx) return { ok: false, error: NO_SESSION };
  const { supabase, user } = ctx;

  // Altas a medias de intentos anteriores: se borran (si no, se acumulan hasta el límite de 10).
  for (const f of user.factors ?? []) {
    if (f.factor_type === "totp" && f.status !== "verified") {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (error) logCode("unenroll", error);
    }
  }

  let lastError: MfaErrorLike | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: uniqueFactorName(new Date(), randomUUID().replace(/-/g, "")),
      issuer: "Pulso",
    });
    if (data && !error) {
      return { ok: true, factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
    }
    lastError = error ?? { code: "unknown" };
    logCode("enroll", lastError);
    if (mfaErrorCode(lastError) !== "mfa_factor_name_conflict") break;
  }
  return { ok: false, error: mfaErrorMessage(lastError ?? {}, "enroll") };
}

async function verifyFactor(factorId: string | null, rawCode: string): Promise<VerifyResult> {
  const parsed = mfaCodeSchema.safeParse(rawCode);
  if (!parsed.success) return { ok: false, field: true, error: parsed.error.issues[0]?.message ?? "El código tiene 6 números." };

  const ctx = await proClient();
  if (!ctx) return { ok: false, error: NO_SESSION };
  const { supabase, user } = ctx;

  const factor = factorId
    ? (user.factors ?? []).find((f) => f.id === factorId && f.factor_type === "totp")
    : (user.factors ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
  if (!factor) {
    if (!factorId) redirect("/pro/seguridad");
    return { ok: false, error: mfaErrorMessage({ code: "mfa_factor_not_found" }, "verify") };
  }

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data });
  if (error) {
    if (isWrongCode(error)) return { ok: false, field: true, error: mfaErrorMessage(error, "verify") };
    logCode("verify", error);
    return { ok: false, error: mfaErrorMessage(error, "verify") };
  }
  return { ok: true };
}

/** Termina el alta: primer código de la app recién añadida. */
export async function confirmTotpEnrollment(factorId: string, code: string): Promise<VerifyResult> {
  if (typeof factorId !== "string" || factorId.length > 64) return { ok: false, error: "Recarga la página e inténtalo de nuevo." };
  return verifyFactor(factorId, code);
}

/** Sesión aal1 → aal2 con el código de la app ya configurada. */
export async function verifyTotp(code: string): Promise<VerifyResult> {
  return verifyFactor(null, code);
}
