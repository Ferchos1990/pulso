import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { optionsToJson, type PlanOption } from "@/lib/logic/meal-options";
import { macrosForGrams, MEALS, type Meal } from "@/lib/logic/nutrition";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

/**
 * Opciones del plan listas para guardar: los alimentos del catálogo que quien guarda puede ver
 * (RLS de foods) se recalculan con sus valores por 100 g; el resto conserva los valores enviados
 * (p. ej. un alimento que se borró después de crear la opción).
 */
export async function resolvePlanOptions(
  supabase: DB,
  meals: Record<Meal, { options: PlanOption[] }>,
): Promise<Record<Meal, ReturnType<typeof optionsToJson>>> {
  const ids = [...new Set(MEALS.flatMap((m) => meals[m].options.flatMap((o) => o.foods.map((f) => f.foodId)).filter((x): x is string => !!x)))];
  const byId = new Map<string, { name: string; kcal: number; protein: number; carbs: number; fat: number }>();
  if (ids.length) {
    const { data } = await supabase.from("foods").select("id, name, kcal, protein, carbs, fat").in("id", ids);
    for (const f of data ?? []) {
      byId.set(f.id, { name: f.name, kcal: Number(f.kcal), protein: Number(f.protein), carbs: Number(f.carbs), fat: Number(f.fat) });
    }
  }
  const out = {} as Record<Meal, ReturnType<typeof optionsToJson>>;
  for (const m of MEALS) {
    out[m] = optionsToJson(
      meals[m].options.map((o) => ({
        name: o.name,
        foods: o.foods.map((f) => {
          const food = f.foodId ? byId.get(f.foodId) : undefined;
          if (!food) return { ...f, foodId: null, kcal: Math.round(f.kcal), protein: r1(f.protein), carbs: r1(f.carbs), fat: r1(f.fat) };
          return { foodId: f.foodId, name: food.name, grams: f.grams, ...macrosForGrams(food, f.grams) };
        }),
      })),
    );
  }
  return out;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
