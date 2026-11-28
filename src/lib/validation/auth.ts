import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;
export const DELETE_CONFIRMATION_WORD = "BORRAR";

const email = z
  .string({ error: "Escribe tu email." })
  .trim()
  .toLowerCase()
  .min(1, "Escribe tu email.")
  .pipe(z.email("Ese email no parece válido."));

const password = z
  .string({ error: "Escribe una contraseña." })
  .min(PASSWORD_MIN_LENGTH, `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(72, "La contraseña no puede tener más de 72 caracteres.");

export const displayNameSchema = z
  .string({ error: "Escribe tu nombre." })
  .trim()
  .min(1, "Escribe tu nombre.")
  .max(60, "El nombre no puede tener más de 60 caracteres.");

export const signUpSchema = z.object({
  displayName: displayNameSchema,
  email,
  password,
  // La casilla llega como "on" solo si está marcada (desmarcada por defecto).
  adult: z.literal("on", { error: "Debes confirmar que eres mayor de 18 años." }),
  terms: z.literal("on", { error: "Debes aceptar las condiciones de uso y la política de privacidad." }),
});

export const signInSchema = z.object({
  email,
  password: z.string({ error: "Escribe tu contraseña." }).min(1, "Escribe tu contraseña."),
});

export const emailOnlySchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden.",
  });

export const updateProfileSchema = z.object({ displayName: displayNameSchema });

export const deleteAccountSchema = z.object({
  confirm: z.literal(DELETE_CONFIRMATION_WORD, {
    error: `Escribe ${DELETE_CONFIRMATION_WORD} para confirmar.`,
  }),
});

/** Errores por campo, listos para mostrar en el formulario. */
export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/**
 * Solo permite redirigir a rutas internas ("/hoy"), nunca a otro dominio
 * ("//evil.com", "https://..."). Evita redirecciones abiertas.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/hoy"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
