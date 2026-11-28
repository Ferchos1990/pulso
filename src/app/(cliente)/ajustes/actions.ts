"use server";

import type { FormState } from "@/lib/auth/form-state";
import { requireUser } from "@/lib/auth/session";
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
