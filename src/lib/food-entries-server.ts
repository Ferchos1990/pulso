import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

export type NewEntry = { name: string; food_id: string | null; grams: number; kcal: number; protein: number; carbs: number; fat: number };

/**
 * Inserta varias entradas en una toma (opciones del plan, «Repetir lo de ayer», meal prep).
 * food_id solo si el usuario puede ver ese alimento. Devuelve false si no se pudo guardar.
 */
export async function insertEntries(supabase: DB, userId: string, day: string, meal: string, rows: NewEntry[]): Promise<boolean> {
  if (!rows.length) return true;
  const ids = [...new Set(rows.map((r) => r.food_id).filter((x): x is string => !!x))];
  let visible = new Set<string>();
  if (ids.length) {
    const { data } = await supabase.from("foods").select("id").in("id", ids);
    visible = new Set((data ?? []).map((f) => f.id));
  }
  const { error } = await supabase.from("food_entries").insert(
    rows.map((r) => ({
      user_id: userId,
      day,
      meal,
      name: r.name,
      food_id: r.food_id && visible.has(r.food_id) ? r.food_id : null,
      grams: r.grams,
      kcal: Math.round(r.kcal),
      protein: r.protein,
      carbs: r.carbs,
      fat: r.fat,
    })),
  );
  return !error;
}
