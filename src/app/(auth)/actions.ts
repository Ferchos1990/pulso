"use server";

import { redirect } from "next/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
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
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const { displayName, email, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await getAppOrigin()}/auth/confirm`,
      // El trigger handle_new_user guarda el nombre y la fecha de la confirmación de edad.
      data: { display_name: displayName, adult_confirmed: true },
    },
  });
  if (error) return { message: authErrorMessage(error), values };

  // Si la confirmación de email estuviera desactivada, Supabase ya devuelve sesión.
  if (data.session) redirect("/hoy");
  redirect(`/verifica-tu-email?email=${encodeURIComponent(email)}`);
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = signInSchema.safeParse({ ...values, password: text(formData, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { message: authErrorMessage(error), values };
  redirect("/hoy");
}

const MAGIC_LINK_SENT =
  "Si hay una cuenta con ese email, te hemos enviado un enlace para entrar. Revisa tu bandeja de entrada.";

export async function sendMagicLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = emailOnlySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      // Solo cuentas existentes: el alta pasa siempre por /registro (casilla de mayor de edad).
      shouldCreateUser: false,
      emailRedirectTo: `${await getAppOrigin()}/auth/confirm`,
    },
  });
  // Mismo mensaje exista o no la cuenta, para no revelar qué emails están registrados.
  if (error && error.code?.startsWith("over_")) return { message: authErrorMessage(error), values };
  return { ok: true, message: MAGIC_LINK_SENT, values };
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { email: text(formData, "email") };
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

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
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
