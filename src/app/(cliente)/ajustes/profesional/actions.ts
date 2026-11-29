"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/form-state";
import { getProProfile } from "@/lib/auth/pro";
import { requireUser } from "@/lib/auth/session";
import { DPA_VERSION } from "@/lib/logic/linking";
import { fieldErrors } from "@/lib/validation/auth";
import { activateProSchema, updateProSchema } from "@/lib/validation/linking";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/**
 * Alta o edición de los datos profesionales. La fecha de aceptación del contrato de encargo
 * y de la declaración de cualificación la pone la base de datos (trigger de la migración 0006).
 */
export async function saveProProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    kind: str(formData, "kind"),
    licenseNumber: str(formData, "licenseNumber"),
    qualifications: str(formData, "qualifications"),
    businessName: str(formData, "businessName"),
  };
  const { supabase, userId } = await requireUser();
  const existing = await getProProfile(supabase, userId);

  if (!existing) {
    const parsed = activateProSchema.safeParse({
      ...values,
      declareQualification: formData.get("declareQualification") ?? undefined,
      acceptDpa: formData.get("acceptDpa") ?? undefined,
    });
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
    const d = parsed.data;
    const { error } = await supabase.from("professional_profiles").insert({
      user_id: userId,
      kind: d.kind,
      license_number: d.licenseNumber,
      qualifications: d.qualifications,
      business_name: d.businessName,
      dpa_version: DPA_VERSION,
      dpa_accepted_at: new Date().toISOString(), // la base de datos lo sustituye por now()
    });
    if (error) return { message: "No hemos podido activar el modo profesional. Inténtalo de nuevo.", values };
    revalidatePath("/", "layout");
    // Siguiente paso obligatorio: la app de autenticación (MFA).
    redirect("/pro/seguridad");
  }

  const parsed = updateProSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const d = parsed.data;
  const { error } = await supabase
    .from("professional_profiles")
    .update({
      kind: d.kind,
      license_number: d.licenseNumber,
      qualifications: d.qualifications,
      business_name: d.businessName,
    })
    .eq("user_id", userId);
  if (error) return { message: "No hemos podido guardar los cambios. Inténtalo de nuevo.", values };
  revalidatePath("/", "layout");
  return { ok: true, message: "Datos profesionales guardados.", values };
}
