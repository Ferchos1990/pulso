/**
 * Opciones del plan por comidas (tanda 4): cada toma puede tener varias opciones con sus
 * alimentos y cantidades, y en Comida un toque anota la opción entera. Funciones puras.
 */
import { MEAL_LABEL, type Meal } from "./nutrition";

export const MAX_OPTIONS = 8;
export const MAX_OPTION_FOODS = 15;

export type OptionFood = {
  /** Alimento del catálogo (null si se borró o si no lo puede ver quien anota). */
  foodId: string | null;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type PlanOption = { name: string; foods: OptionFood[] };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);

/** Lee las opciones guardadas (jsonb) sin fiarse de su forma. */
export function parseOptions(raw: unknown): PlanOption[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanOption[] = [];
  for (const o of raw.slice(0, MAX_OPTIONS)) {
    if (!o || typeof o !== "object") continue;
    const r = o as { name?: unknown; foods?: unknown };
    const foods: OptionFood[] = [];
    for (const f of Array.isArray(r.foods) ? r.foods.slice(0, MAX_OPTION_FOODS) : []) {
      if (!f || typeof f !== "object") continue;
      const x = f as Record<string, unknown>;
      if (typeof x.name !== "string" || !x.name.trim()) continue;
      foods.push({
        foodId: typeof x.food_id === "string" ? x.food_id : null,
        name: x.name.trim().slice(0, 80),
        grams: num(x.grams),
        kcal: num(x.kcal),
        protein: num(x.protein),
        carbs: num(x.carbs),
        fat: num(x.fat),
      });
    }
    if (!foods.length) continue;
    out.push({ name: typeof r.name === "string" ? r.name.trim().slice(0, 60) : "", foods });
  }
  return out;
}

/** Forma con la que se guarda en `meal_plan_items.options`. */
export function optionsToJson(options: readonly PlanOption[]) {
  return options.map((o) => ({
    name: o.name,
    foods: o.foods.map((f) => ({
      food_id: f.foodId,
      name: f.name,
      grams: f.grams,
      kcal: f.kcal,
      protein: f.protein,
      carbs: f.carbs,
      fat: f.fat,
    })),
  }));
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Totales de una opción. */
export function optionTotals(o: PlanOption): { kcal: number; protein: number; carbs: number; fat: number } {
  const t = o.foods.reduce(
    (a, f) => ({ kcal: a.kcal + f.kcal, protein: a.protein + f.protein, carbs: a.carbs + f.carbs, fat: a.fat + f.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { kcal: Math.round(t.kcal), protein: r1(t.protein), carbs: r1(t.carbs), fat: r1(t.fat) };
}

/** «Desayuno · Opción 2» (o el nombre que le dio quien hizo el plan). */
export function optionLabel(meal: Meal, index: number, o: Pick<PlanOption, "name">): string {
  return o.name || `${MEAL_LABEL[meal]} · Opción ${index + 1}`;
}

/** Nombre corto para el botón: el nombre propio o «Opción N». */
export function optionShortName(index: number, o: Pick<PlanOption, "name">): string {
  return o.name || `Opción ${index + 1}`;
}
