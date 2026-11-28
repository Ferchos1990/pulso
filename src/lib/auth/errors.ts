/**
 * Traduce los códigos de error de Supabase Auth a mensajes en español.
 * https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const MESSAGES: Record<string, string> = {
  invalid_credentials: "Email o contraseña incorrectos.",
  user_already_exists: "Ya existe una cuenta con ese email. Entra con tu contraseña.",
  email_not_confirmed:
    "Aún no has confirmado tu email. Abre el enlace que te enviamos al registrarte.",
  over_email_send_rate_limit:
    "Hemos enviado demasiados emails en poco tiempo. Espera unos minutos y vuelve a intentarlo.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  weak_password: "Esa contraseña es demasiado débil. Prueba con una más larga o menos común.",
  same_password: "La nueva contraseña debe ser distinta de la anterior.",
  email_address_invalid: "Ese email no parece válido.",
  signup_disabled: "El registro está cerrado temporalmente.",
  session_not_found: "Tu sesión ha caducado. Vuelve a iniciar sesión.",
  otp_expired: "El enlace ha caducado o ya se ha usado. Pide uno nuevo.",
};

export const GENERIC_ERROR = "Algo ha fallado. Inténtalo de nuevo en unos minutos.";

export function authErrorMessage(error: { code?: string | null } | null | undefined): string {
  return (error?.code && MESSAGES[error.code]) || GENERIC_ERROR;
}
