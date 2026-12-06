import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/logic/dates";
import { foodsToJson, parseFoods, slotOrder, type PrepBatch, type PrepFood, type PrepSlot, type PrepStatus } from "@/lib/logic/meal-prep";
import { macrosForGrams, type Meal } from "@/lib/logic/nutrition";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

/** Nombres de los profesionales que propusieron algo (RLS: solo perfiles con vínculo activo). */
async function proposerNames(supabase: DB, clientId: string, ids: (string | null)[]): Promise<Map<string, string>> {
  const others = [...new Set(ids.filter((x): x is string => !!x && x !== clientId))];
  const out = new Map<string, string>();
  if (!others.length) return out;
  const { data } = await supabase.from("profiles").select("id, display_name").in("id", others);
  for (const id of others) out.set(id, data?.find((p) => p.id === id)?.display_name?.trim() || "tu profesional");
  return out;
}

/**
 * Lotes del cliente. `viewerId` = quien mira (el cliente o su profesional): el profesional solo
 * puede cambiar los que creó él (también lo exige RLS).
 */
export async function getBatches(supabase: DB, clientId: string, viewerId: string): Promise<PrepBatch[]> {
  const { data } = await supabase
    .from("prep_batches")
    .select("id, name, servings, ingredients, created_by")
    .eq("user_id", clientId)
    .order("created_at", { ascending: false })
    .limit(200);
  const names = await proposerNames(supabase, clientId, (data ?? []).map((b) => b.created_by));
  return (data ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    servings: b.servings,
    ingredients: parseFoods(b.ingredients),
    proposedBy: b.created_by && b.created_by !== clientId ? (names.get(b.created_by) ?? "tu profesional") : null,
    editable: viewerId === clientId || b.created_by === viewerId,
  }));
}

/**
 * Tomas planificadas en [from, to). La respuesta (seguido / otra cosa) sale de prep_answers, que
 * el profesional solo ve con permiso de ver nutrición (si no, status = null).
 */
export async function getSlots(supabase: DB, clientId: string, from: string, to: string): Promise<PrepSlot[]> {
  const { data } = await supabase
    .from("prep_slots")
    .select("id, day, meal, batch_id, servings, name, foods, created_by, prep_answers(status)")
    .eq("user_id", clientId)
    .gte("day", from)
    .lte("day", addDays(to, -1))
    .limit(500);
  const names = await proposerNames(supabase, clientId, (data ?? []).map((s) => s.created_by));
  return (data ?? [])
    .map((s) => {
      const answer = Array.isArray(s.prep_answers) ? s.prep_answers[0] : s.prep_answers;
      return {
        id: s.id,
        day: s.day,
        meal: s.meal as Meal,
        batchId: s.batch_id,
        servings: Number(s.servings),
        name: s.name,
        foods: parseFoods(s.foods),
        status: (answer?.status as PrepStatus | undefined) ?? null,
        proposedBy: s.created_by && s.created_by !== clientId ? (names.get(s.created_by) ?? "tu profesional") : null,
      };
    })
    .sort(slotOrder);
}

/** Raciones asignadas de cada lote (todas las semanas), para «quedan N raciones». */
export async function getBatchUsage(supabase: DB, clientId: string): Promise<{ batchId: string; servings: number }[]> {
  const { data } = await supabase.from("prep_slots").select("batch_id, servings").eq("user_id", clientId).not("batch_id", "is", null).limit(2000);
  return (data ?? []).map((s) => ({ batchId: s.batch_id!, servings: Number(s.servings) }));
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Alimentos listos para guardar: los del catálogo que quien guarda puede ver (RLS de foods) se
 * recalculan con sus valores por 100 g; el resto conserva los valores enviados.
 */
export async function resolveFoods(supabase: DB, foods: PrepFood[]): Promise<ReturnType<typeof foodsToJson>> {
  const ids = [...new Set(foods.map((f) => f.foodId).filter((x): x is string => !!x))];
  const byId = new Map<string, { name: string; kcal: number; protein: number; carbs: number; fat: number }>();
  if (ids.length) {
    const { data } = await supabase.from("foods").select("id, name, kcal, protein, carbs, fat").in("id", ids);
    for (const f of data ?? []) byId.set(f.id, { name: f.name, kcal: Number(f.kcal), protein: Number(f.protein), carbs: Number(f.carbs), fat: Number(f.fat) });
  }
  return foodsToJson(
    foods.map((f) => {
      const food = f.foodId ? byId.get(f.foodId) : undefined;
      if (!food) return { ...f, foodId: null, kcal: Math.round(f.kcal), protein: r1(f.protein), carbs: r1(f.carbs), fat: r1(f.fat) };
      return { foodId: f.foodId, name: food.name, grams: f.grams, ...macrosForGrams(food, f.grams) };
    }),
  );
}
