"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { MEALS } from "@/lib/logic/nutrition";
import type { Json } from "@/lib/supabase/types";
import { importSettingsSchema, parseImportBatch } from "@/lib/validation/import";

type BatchResult = { ok: true; inserted: number } | { ok: false; error: string };

const GENERIC = "No hemos podido importar una parte de los datos. Vuelve a intentarlo: lo que ya se importó no se duplicará.";

/**
 * Importa un lote del Pulso v1 con la sesión del usuario.
 * `import_v1_rows` es SECURITY INVOKER: RLS se aplica igual que en el resto de la app,
 * y salta los registros que ya existan (mismo id original).
 * No se registra el contenido en logs: son datos de salud.
 */
export async function importV1Batch(input: unknown): Promise<BatchResult> {
  const batch = parseImportBatch(input);
  if (!batch) return { ok: false, error: "El archivo contiene datos que no podemos importar." };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("import_v1_rows", {
    p_kind: batch.kind,
    p_rows: batch.rows as Json,
  });
  if (error) return { ok: false, error: GENERIC };
  return { ok: true, inserted: data ?? 0 };
}

type SettingsResult =
  | { ok: true; goals: boolean; settings: boolean; plan: "created" | "kept" | "none" }
  | { ok: false; error: string };

/**
 * Objetivos diarios, ajustes (descanso, campana, avisos) y plan por comidas.
 * El plan solo se crea si el usuario no tiene ya uno activo (no pisa el de su dietista
 * ni uno creado en v2); así importar dos veces no crea planes repetidos.
 */
export async function importV1Settings(input: unknown): Promise<SettingsResult> {
  const parsed = importSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "El archivo contiene ajustes que no podemos importar." };
  const { goals, userSettings, mealPlan } = parsed.data;
  const { supabase, userId } = await requireUser();
  const fail = { ok: false as const, error: "No hemos podido importar los objetivos y ajustes. Inténtalo de nuevo." };

  if (goals) {
    const { error } = await supabase
      .from("nutrition_goals")
      .upsert({ user_id: userId, ...goals, updated_by: userId, updated_at: new Date().toISOString() });
    if (error) return fail;
  }

  const hasSettings = Object.keys(userSettings).length > 0;
  if (hasSettings) {
    const { error } = await supabase.from("user_settings").update(userSettings).eq("user_id", userId);
    if (error) return fail;
  }

  let plan: "created" | "kept" | "none" = "none";
  if (mealPlan) {
    const { data: active, error: readError } = await supabase
      .from("meal_plans")
      .select("id")
      .eq("client_id", userId)
      .eq("active", true)
      .maybeSingle();
    if (readError) return fail;
    if (active) {
      plan = "kept";
    } else {
      // id generado aquí e insert sin RETURNING (can_view_plan no ve la fila nueva; ver docs/03).
      const planId = randomUUID();
      const { error } = await supabase
        .from("meal_plans")
        .insert({ id: planId, client_id: userId, created_by: userId, name: mealPlan.name, active: true });
      if (error) return fail;
      const { error: itemsError } = await supabase
        .from("meal_plan_items")
        .insert(MEALS.map((m) => ({ plan_id: planId, meal: m, ...mealPlan.meals[m] })));
      if (itemsError) {
        await supabase.from("meal_plans").delete().eq("id", planId);
        return fail;
      }
      plan = "created";
    }
  }

  revalidatePath("/", "layout");
  return { ok: true, goals: goals != null, settings: hasSettings, plan };
}
