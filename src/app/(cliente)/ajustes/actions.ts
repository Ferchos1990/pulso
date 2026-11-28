"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { requireUser } from "@/lib/auth/session";
import { firstError, trainingSettingsSchema } from "@/lib/validation/activity";
import { fieldErrors, updateProfileSchema } from "@/lib/validation/auth";

export async function updateDisplayName(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formData.get("displayName");
  const values = { displayName: typeof raw === "string" ? raw : "" };
  const parsed = updateProfileSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const { supabase, userId } = await requireUser();
  // RLS (profiles_update) garantiza que solo puedes cambiar tu propio perfil.
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName })
    .eq("id", userId);
  if (error) return { message: "No hemos podido guardar el nombre. Inténtalo de nuevo.", values };
  return { ok: true, message: "Nombre guardado.", values: { displayName: parsed.data.displayName } };
}

/** Campana al terminar el descanso y descanso por defecto entre series. */
export async function saveTrainingSettings(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = trainingSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("user_settings")
    .update({ bell: parsed.data.bell, rest_default_seconds: parsed.data.restDefault })
    .eq("user_id", userId);
  if (error) return { ok: false, error: "No hemos podido guardar los ajustes. Inténtalo de nuevo." };
  revalidatePath("/", "layout");
  return { ok: true };
}
