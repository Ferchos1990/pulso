// Interruptores de las funciones de acceso que dependen de enviar emails.
// Están APAGADOS por defecto: se activan cuando tengamos SMTP con dominio propio (docs/07, H11).
//
//   AUTH_PASSWORD_RECOVERY=on   → enlace "¿Has olvidado tu contraseña?" y pantallas /recuperar y /nueva-contrasena.
//   AUTH_EMAIL_CONFIRMATION=on  → tras registrarse se pide confirmar el email (requiere activar
//                                 "Confirm email" en Supabase) y se ofrece reenviar el enlace.
//
// Son variables de servidor (sin NEXT_PUBLIC_): en Vercel hay que volver a desplegar tras cambiarlas.

export function isOn(value: string | undefined): boolean {
  return ["on", "true", "1", "yes"].includes((value ?? "").trim().toLowerCase());
}

export function passwordRecoveryEnabled(): boolean {
  return isOn(process.env.AUTH_PASSWORD_RECOVERY);
}

export function emailConfirmationEnabled(): boolean {
  return isOn(process.env.AUTH_EMAIL_CONFIRMATION);
}
