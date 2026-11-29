// Traducción al español de los errores de MFA (TOTP) de Supabase Auth.
// Pura para poder probarla con Vitest. El código técnico se muestra entre paréntesis para que,
// si vuelve a fallar, sepamos exactamente qué ha pasado (no contiene datos personales).

export type MfaErrorLike = { code?: string | null; status?: number | null; message?: string | null; name?: string | null };

export type MfaStep = "enroll" | "verify";

/** Código corto y estable para identificar el error (code de Supabase, o HTTP, o red). */
export function mfaErrorCode(e: MfaErrorLike): string {
  if (e.code) return e.code;
  if (e.name === "AuthRetryableFetchError" || e.status === 0) return "network";
  if (e.status) return `http_${e.status}`;
  return "unknown";
}

export function mfaErrorMessage(e: MfaErrorLike, step: MfaStep): string {
  const code = mfaErrorCode(e);
  const tag = ` (código: ${code})`;
  switch (code) {
    case "mfa_totp_enroll_not_enabled":
    case "mfa_totp_enroll_disabled":
      return `La app de autenticación no está activada en el servidor de Pulso. Avisa al equipo de Pulso.${tag}`;
    case "mfa_totp_verify_not_enabled":
      return `La comprobación de códigos no está activada en el servidor de Pulso. Avisa al equipo de Pulso.${tag}`;
    case "too_many_enrolled_mfa_factors":
      return `Hay demasiadas altas a medias de la app de autenticación en tu cuenta. Recarga la página para limpiarlas e inténtalo de nuevo.${tag}`;
    case "mfa_factor_name_conflict":
      return `Ya había un alta en curso. Pulsa «Reintentar».${tag}`;
    case "insufficient_aal":
      return `Para cambiar la app de autenticación primero tienes que escribir un código de la que ya tienes.${tag}`;
    case "session_not_found":
    case "session_expired":
    case "refresh_token_not_found":
    case "user_not_found":
    case "no_session":
    case "bad_jwt":
    case "http_401":
    case "http_403":
      return `Tu sesión ha caducado. Sal de Pulso y vuelve a entrar.${tag}`;
    case "over_request_rate_limit":
    case "too_many_requests":
    case "http_429":
      return `Demasiados intentos. Espera un minuto y vuelve a probar.${tag}`;
    case "mfa_verification_failed":
    case "mfa_challenge_expired":
    case "invalid_credentials":
      return "Ese código no es correcto o ha caducado. Escribe el que aparece ahora en la app.";
    case "mfa_factor_not_found":
      return `No encontramos tu alta de la app de autenticación. Recarga la página para empezar de nuevo.${tag}`;
    case "network":
      return `No hemos podido conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.${tag}`;
    default:
      return step === "enroll"
        ? `No hemos podido preparar la app de autenticación. Pulsa «Reintentar».${tag}`
        : `No hemos podido comprobar el código. Inténtalo de nuevo.${tag}`;
  }
}

/** ¿Es un error de código mal escrito/caducado (se muestra junto al campo)? */
export function isWrongCode(e: MfaErrorLike): boolean {
  return ["mfa_verification_failed", "mfa_challenge_expired", "invalid_credentials"].includes(mfaErrorCode(e));
}

/** Nombre único del factor: Supabase no admite dos factores con el mismo nombre en una cuenta. */
export function uniqueFactorName(now: Date, random: string): string {
  return `Pulso ${now.toISOString().slice(0, 10)} ${random.slice(0, 8)}`;
}
