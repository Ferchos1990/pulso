/**
 * Meal prep semanal (tanda 7): lotes cocinados de una vez y plan de la semana por tomas.
 * Funciones puras (sin base de datos). Ver docs/05 · Meal prep.
 */
import { addDays, startOfWeekKey } from "./dates";
import { kcalBand, goalTypeOf, MEALS, sumMacros, type Goals, type Macros, type Meal } from "./nutrition";
import { parseOptions, type OptionFood } from "./meal-options";

export const MAX_BATCH_INGREDIENTS = 30;
export const MAX_BATCH_SERVINGS = 50;
export const MAX_SLOT_SERVINGS = 10;

/** Un alimento con su cantidad (misma forma que las opciones del plan). */
export type PrepFood = OptionFood;

export type PrepBatch = {
  id: string;
  name: string;
  servings: number;
  /** Ingredientes del lote entero. */
  ingredients: PrepFood[];
  /** Nombre del profesional que lo propuso (null si es del cliente). */
  proposedBy: string | null;
  /** true si quien mira puede cambiarlo y borrarlo. */
  editable: boolean;
};

export type PrepStatus = "followed" | "skipped";

export type PrepSlot = {
  id: string;
  day: string;
  meal: Meal;
  batchId: string | null;
  servings: number;
  name: string;
  /** Alimentos de lo planificado para esa toma (ya multiplicados por las raciones). */
  foods: PrepFood[];
  /** Respuesta del cliente; null sin responder (o si quien mira no puede verla). */
  status: PrepStatus | null;
  proposedBy: string | null;
};

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Lee una lista de alimentos guardada (jsonb) sin fiarse de su forma. */
export function parseFoods(raw: unknown, max = MAX_BATCH_INGREDIENTS): PrepFood[] {
  // Reutiliza el lector de las opciones del plan (misma forma por alimento).
  const opts = parseOptions(Array.isArray(raw) ? [{ name: "", foods: raw }] : []);
  return (opts[0]?.foods ?? []).slice(0, max);
}

/** Forma con la que se guardan los alimentos (jsonb). */
export function foodsToJson(foods: readonly PrepFood[]) {
  return foods.map((f) => ({
    food_id: f.foodId,
    name: f.name,
    grams: r1(f.grams),
    kcal: Math.round(f.kcal),
    protein: r1(f.protein),
    carbs: r1(f.carbs),
    fat: r1(f.fat),
  }));
}

/** Suma de kcal y macros de una lista de alimentos. */
export function foodsTotals(foods: readonly PrepFood[]): Macros {
  const t = sumMacros(foods.map((f) => ({ kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })));
  return { kcal: Math.round(t.kcal), protein: r1(t.protein), carbs: r1(t.carbs), fat: r1(t.fat) };
}

/** Kcal y macros de una ración: total del lote ÷ raciones. */
export function perServing(b: Pick<PrepBatch, "ingredients" | "servings">): Macros {
  const t = foodsTotals(b.ingredients);
  const n = Math.max(1, b.servings);
  return { kcal: Math.round(t.kcal / n), protein: r1(t.protein / n), carbs: r1(t.carbs / n), fat: r1(t.fat / n) };
}

/** Multiplica cada alimento por `factor` (gramos y valores). */
export function scaleFoods(foods: readonly PrepFood[], factor: number): PrepFood[] {
  const k = Number.isFinite(factor) && factor > 0 ? factor : 0;
  return foods.map((f) => ({
    ...f,
    grams: r1(f.grams * k),
    kcal: Math.round(f.kcal * k),
    protein: r1(f.protein * k),
    carbs: r1(f.carbs * k),
    fat: r1(f.fat * k),
  }));
}

/** Alimentos de `servings` raciones de un lote. */
export function batchPortion(b: Pick<PrepBatch, "ingredients" | "servings">, servings: number): PrepFood[] {
  return scaleFoods(b.ingredients, servings / Math.max(1, b.servings));
}

/**
 * Ajustar la cantidad antes de anotar: cada alimento con los gramos nuevos y sus valores en
 * proporción (si un alimento tenía 0 g, conserva sus valores). Gramos ≤ 0 lo quitan.
 */
export function withGrams(foods: readonly PrepFood[], grams: readonly number[]): PrepFood[] {
  const out: PrepFood[] = [];
  foods.forEach((f, i) => {
    const g = grams[i];
    if (g == null || !Number.isFinite(g)) return out.push(f);
    if (g <= 0) return;
    if (!(f.grams > 0)) return out.push(f);
    const k = g / f.grams;
    out.push({ ...f, grams: r1(g), kcal: Math.round(f.kcal * k), protein: r1(f.protein * k), carbs: r1(f.carbs * k), fat: r1(f.fat * k) });
  });
  return out;
}

/** Raciones que quedan de un lote: raciones − las asignadas en cualquier semana. */
export function remainingServings(b: Pick<PrepBatch, "id" | "servings">, slots: readonly Pick<PrepSlot, "batchId" | "servings">[]): number {
  const used = slots.filter((s) => s.batchId === b.id).reduce((a, s) => a + s.servings, 0);
  return Math.round((b.servings - used) * 100) / 100;
}

/** Los siete días (lunes a domingo) de la semana que contiene `day`. */
export function weekDays(day: string): string[] {
  const monday = startOfWeekKey(day);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export type PlannedDay = {
  day: string;
  totals: Macros;
  /** Tomas con meal prep ese día. */
  meals: number;
  /** Rango aceptable de kcal del día según el tipo de objetivo. */
  band: { min: number; max: number };
  /** "in" dentro del rango, "low" por debajo, "high" por encima; null sin nada planificado. */
  kcalState: "in" | "low" | "high" | null;
};

/** Kcal y macros planificadas de un día frente al objetivo y su rango aceptable. */
export function plannedDay(day: string, slots: readonly PrepSlot[], goals: Goals): PlannedDay {
  const list = slots.filter((s) => s.day === day);
  const totals = foodsTotals(list.flatMap((s) => s.foods));
  const band = kcalBand(goals.kcal, goalTypeOf(goals), "day");
  const kcalState = !list.length ? null : totals.kcal < band.min ? "low" : totals.kcal > band.max ? "high" : "in";
  return { day, totals, meals: list.length, band, kcalState };
}

export type PrepAdherence = { followed: number; planned: number };

/**
 * «Meal prep seguido: X de Y comidas planificadas». Cuentan las tomas planificadas de días ya
 * pasados y las de hoy que ya se han respondido (las de hoy sin responder aún no cuentan; las de
 * días futuros, tampoco). X = las marcadas como seguidas.
 */
export function prepAdherence(slots: readonly Pick<PrepSlot, "day" | "status">[], today: string): PrepAdherence {
  let followed = 0;
  let planned = 0;
  for (const s of slots) {
    if (s.day > today) continue;
    if (s.day === today && s.status == null) continue;
    planned++;
    if (s.status === "followed") followed++;
  }
  return { followed, planned };
}

/**
 * «Copiar semana anterior»: las tomas de la semana anterior movidas 7 días, solo en las tomas
 * que aún están vacías (lo que ya hay planificado no se toca).
 */
export function copyWeek<T extends { day: string; meal: string }>(previous: readonly T[], current: readonly { day: string; meal: string }[]): T[] {
  const taken = new Set(current.map((s) => `${s.day}|${s.meal}`));
  return previous
    .map((s) => ({ ...s, day: addDays(s.day, 7) }))
    .filter((s) => !taken.has(`${s.day}|${s.meal}`));
}

/** Orden de las tomas para listar. */
export function slotOrder(a: Pick<PrepSlot, "day" | "meal">, b: Pick<PrepSlot, "day" | "meal">): number {
  return a.day.localeCompare(b.day) || MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal);
}

/** «1 ración», «1,5 raciones». */
export function servingsLabel(n: number): string {
  const v = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace(".", ",");
  return `${v} ${n === 1 ? "ración" : "raciones"}`;
}
