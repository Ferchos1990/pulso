"use server";

import { redirect } from "next/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
import { emailConfirmationEnabled, passwordRecoveryEnabled } from "@/lib/auth/features";
import { LEGAL_VERSION } from "@/lib/legal";
import { getAppOrigin } from "@/lib/auth/origin";
import type { FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/supabase/server";
import {
  emailOnlySchema,
  fieldErrors,
  newPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { displayName: text(formData, "displayName"), email: text(formData, "email") };
  const parsed = signUpSchema.safeParse({
    ...values,
    password: text(formData, "password"),
    adult: formData.get("adult") ?? undefined,
    terms: formData.get("terms") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const { displayName, email, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await getAppOrigin()}/auth/confirm`,
      // El trigger handle_new_user guarda el nombre y las fechas de la confirmación de edad
      // y de la aceptación de condiciones (con su versión).
      data: { display_name: displayName, adult_confirmed: true, terms_accepted: true, terms_version: LEGAL_VERSION },
    },
  });
  if (error) return { message: authErrorMessage(error), values };

  // Con la confirmación de email desactivada en Supabase, devuelve la sesión y entramos.
  // Con ella activada (AUTH_EMAIL_CONFIRMATION=on), el usuario va a "Revisa tu email".
  if (data.session) redirect("/hoy");
  redirect(`/verifica-tu-email?email=${encodeURIComponent(email)}`);
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = signInSchema.safeParse({ ...values, password: text(formData, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error?.code === "email_not_confirmed" && emailConfirmationEnabled()) {
    redirect(`/verifica-tu-email?email=${encodeURIComponent(parsed.data.email)}`);
  }
  if (error) return { message: authErrorMessage(error), values };
  redirect("/hoy");
}

const DISABLED_MESSAGE = "Esta opción todavía no está disponible.";

// Recuperar contraseña: desactivado hasta tener SMTP propio (AUTH_PASSWORD_RECOVERY=on). Ver docs/07, H11.
export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { email: text(formData, "email") };
  if (!passwordRecoveryEnabled()) return { message: DISABLED_MESSAGE, values };
  const parsed = emailOnlySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await getAppOrigin()}/auth/recuperar`,
  });
  if (error && error.code?.startsWith("over_")) return { message: authErrorMessage(error), values };
  return {
    ok: true,
    message:
      "Si hay una cuenta con ese email, te hemos enviado un enlace para crear una contraseña nueva.",
    values,
  };
}

// Reenviar el email de confirmación del registro (AUTH_EMAIL_CONFIRMATION=on).
export async function resendConfirmation(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  if (!emailConfirmationEnabled()) return { message: DISABLED_MESSAGE, values };
  const parsed = emailOnlySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${await getAppOrigin()}/auth/confirm` },
  });
  if (error && error.code?.startsWith("over_")) return { message: authErrorMessage(error), values };
  // Mismo mensaje exista o no la cuenta: no revela qué emails están registrados.
  return {
    ok: true,
    message: "Si tu cuenta está pendiente de confirmar, te hemos enviado un enlace nuevo.",
    values,
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!passwordRecoveryEnabled()) return { message: DISABLED_MESSAGE };
  const parsed = newPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirm: text(formData, "confirm"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: authErrorMessage(error) };
  redirect("/hoy");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
