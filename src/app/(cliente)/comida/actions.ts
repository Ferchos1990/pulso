"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { checkGoals } from "@/lib/goals-server";
import { resolvePlanOptions } from "@/lib/meal-options-server";
import { addDays, madridToday } from "@/lib/logic/dates";
import { parseOptions } from "@/lib/logic/meal-options";
import { isFoodCategory, macrosForGrams, MEAL_LABEL, MEALS, parseOffProduct, per100FromBase } from "@/lib/logic/nutrition";
import {
  addFoodEntrySchema,
  firstError,
  foodSchema,
  goalsRow,
  goalsSchema,
  barcodeSchema,
  markSchema,
  mealPlanSchema,
  planOptionLogSchema,
  repeatMealSchema,
  quickAddSchema,
  updateEntrySchema,
} from "@/lib/validation/nutrition";
import type { FoodView } from "./data";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GENERIC = "No hemos podido guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";
const FUTURE = "No puedes anotar comidas de días que aún no han llegado.";
const uuid = z.uuid();

function done<T extends object>(extra?: T): ActionResult<T> {
  revalidatePath("/", "layout");
  return { ok: true, ...(extra as T) };
}

// ─────────────────────────────────────────────
// Registro del día
// ─────────────────────────────────────────────

export async function addFoodEntry(input: unknown): Promise<ActionResult<{ name: string }>> {
  const parsed = addFoodEntrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { day, meal, foodId, grams } = parsed.data;
  if (day > madridToday()) return { ok: false, error: FUTURE };
  const { supabase, userId } = await requireUser();
  // Los valores salen del alimento guardado, no de lo que envíe el navegador.
  const { data: food } = await supabase
    .from("foods")
    .select("id, name, kcal, protein, carbs, fat, owner_id")
    .eq("id", foodId)
    .maybeSingle();
  if (!food || (food.owner_id && food.owner_id !== userId)) return { ok: false, error: "No encontramos ese alimento." };
  const v = macrosForGrams(
    { kcal: Number(food.kcal), protein: Number(food.protein), carbs: Number(food.carbs), fat: Number(food.fat) },
    grams,
  );
  const { error } = await supabase.from("food_entries").insert({
    user_id: userId,
    day,
    meal,
    name: food.name,
    food_id: food.id,
    grams,
    kcal: v.kcal,
    protein: v.protein,
    carbs: v.carbs,
    fat: v.fat,
  });
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["nutrition"]);
  return done({ name: food.name });
}

export async function quickAdd(input: unknown): Promise<ActionResult> {
  const parsed = quickAddSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const d = parsed.data;
  if (d.day > madridToday()) return { ok: false, error: FUTURE };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("food_entries").insert({
    user_id: userId,
    day: d.day,
    meal: d.meal,
    name: d.name,
    grams: 0,
    kcal: Math.round(d.kcal),
    protein: d.protein,
    carbs: d.carbs,
    fat: d.fat,
  });
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["nutrition"]);
  return done();
}

export async function updateEntry(input: unknown): Promise<ActionResult> {
  const parsed = updateEntrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const d = parsed.data;
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("food_entries")
    .update({
      name: d.name,
      meal: d.meal,
      grams: d.grams,
      kcal: Math.round(d.kcal),
      protein: Math.round(d.protein * 10) / 10,
      carbs: Math.round(d.carbs * 10) / 10,
      fat: Math.round(d.fat * 10) / 10,
    })
    .eq("id", d.id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: GENERIC };
  return done();
}

export async function deleteEntry(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Registro no válido." };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase.from("food_entries").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error || !data?.length) return { ok: false, error: "No hemos podido quitar el registro." };
  return done();
}

// ─────────────────────────────────────────────
// Comida rápida (tanda 4)
// ─────────────────────────────────────────────

type NewEntry = { name: string; food_id: string | null; grams: number; kcal: number; protein: number; carbs: number; fat: number };

/** Inserta varias entradas en una toma. food_id solo si el usuario puede ver ese alimento. */
async function insertEntries(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  day: string,
  meal: string,
  rows: NewEntry[],
): Promise<boolean> {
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

/** Anota con un toque una opción entera del plan activo («Desayuno · Opción 2»). */
export async function logPlanOption(input: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = planOptionLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { day, meal, index } = parsed.data;
  if (day > madridToday()) return { ok: false, error: FUTURE };
  const { supabase, userId } = await requireUser();
  // Los alimentos salen del plan guardado, no de lo que envíe el navegador.
  const { data: plan } = await supabase
    .from("meal_plans")
    .select("id, meal_plan_items(meal, options)")
    .eq("client_id", userId)
    .eq("active", true)
    .maybeSingle();
  const item = plan?.meal_plan_items.find((i) => i.meal === meal);
  const option = parseOptions(item?.options)[index];
  if (!option) return { ok: false, error: "Esa opción ya no está en tu plan. Recarga la pantalla." };
  const ok = await insertEntries(
    supabase,
    userId,
    day,
    meal,
    option.foods.map((f) => ({ name: f.name, food_id: f.foodId, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })),
  );
  if (!ok) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["nutrition"]);
  return done({ count: option.foods.length });
}

/** Copia en una toma lo que se anotó en esa misma toma el día anterior. */
export async function repeatYesterday(input: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = repeatMealSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { day, meal } = parsed.data;
  if (day > madridToday()) return { ok: false, error: FUTURE };
  const { supabase, userId } = await requireUser();
  const { data } = await supabase
    .from("food_entries")
    .select("name, food_id, grams, kcal, protein, carbs, fat")
    .eq("user_id", userId)
    .eq("day", addDays(day, -1))
    .eq("meal", meal)
    .order("created_at")
    .limit(50);
  if (!data?.length) return { ok: false, error: `El día anterior no anotaste nada en ${MEAL_LABEL[meal].toLowerCase()}.` };
  const ok = await insertEntries(
    supabase,
    userId,
    day,
    meal,
    data.map((e) => ({
      name: e.name,
      food_id: e.food_id,
      grams: Number(e.grams),
      kcal: Number(e.kcal),
      protein: Number(e.protein),
      carbs: Number(e.carbs),
      fat: Number(e.fat),
    })),
  );
  if (!ok) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["nutrition"]);
  return done({ count: data.length });
}

export type BarcodeResult =
  | { ok: true; source: "mine"; food: FoodView }
  | {
      ok: true;
      source: "openfoodfacts";
      product: { barcode: string; name: string; kcal: number; protein: number; carbs: number; fat: number; portion: number | null };
    }
  | { ok: false; error: string };

const OFF_TIMEOUT_MS = 7000;

/**
 * Busca un código de barras: primero en tus alimentos y, si no está, en Open Food Facts.
 * La consulta a Open Food Facts la hace el servidor (no tu teléfono) y solo envía el código:
 * ni tu cuenta ni tu IP llegan a Open Food Facts. Devuelve los valores por 100 g para revisarlos.
 */
export async function lookupBarcode(code: string): Promise<BarcodeResult> {
  const parsed = barcodeSchema.safeParse(typeof code === "string" ? code.trim() : code);
  if (!parsed.success) return { ok: false, error: "No es un código de barras válido." };
  const barcode = parsed.data;
  const { supabase, userId } = await requireUser();

  const { data: mine } = await supabase
    .from("foods")
    .select("id, name, kcal, protein, carbs, fat, portion_g, category")
    .eq("owner_id", userId)
    .eq("barcode", barcode)
    .limit(1)
    .maybeSingle();
  if (mine) return { ok: true, source: "mine", food: toFoodView(mine) };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), OFF_TIMEOUT_MS);
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_es,brands,nutriments,serving_quantity`,
      { headers: { "User-Agent": "Pulso/1.0 (app de bienestar)", Accept: "application/json" }, signal: ctrl.signal, cache: "no-store" },
    );
    if (res.status === 404) return { ok: false, error: "No encontramos ese producto en Open Food Facts. Puedes crearlo a mano." };
    if (!res.ok) return { ok: false, error: "Open Food Facts no responde ahora mismo. Inténtalo de nuevo o créalo a mano." };
    const product = parseOffProduct(await res.json());
    if (!product) return { ok: false, error: "Ese producto no tiene valores nutricionales en Open Food Facts. Puedes crearlo a mano." };
    return { ok: true, source: "openfoodfacts", product: { barcode, ...product } };
  } catch {
    return { ok: false, error: "No hemos podido consultar Open Food Facts. Revisa tu conexión o créalo a mano." };
  } finally {
    clearTimeout(timer);
  }
}

/** Marca manual de una toma; `status: null` la quita y vuelve el cálculo automático. */
export async function setMealMark(input: unknown): Promise<ActionResult> {
  const parsed = markSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { day, meal, status } = parsed.data;
  if (day > madridToday()) return { ok: false, error: FUTURE };
  const { supabase, userId } = await requireUser();
  const { error } = status
    ? await supabase.from("meal_marks").upsert({ user_id: userId, day, meal, status }, { onConflict: "user_id,day,meal" })
    : await supabase.from("meal_marks").delete().eq("user_id", userId).eq("day", day).eq("meal", meal);
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["nutrition"]);
  return done();
}

// ─────────────────────────────────────────────
// Alimentos propios
// ─────────────────────────────────────────────

function foodRow(d: z.output<typeof foodSchema>) {
  const per = per100FromBase(d, d.base);
  return {
    name: d.name,
    kcal: per.kcal,
    protein: per.protein,
    carbs: per.carbs,
    fat: per.fat,
    // Sin ración indicada: si los valores eran para otra cantidad (p. ej. una taza), esa es la ración.
    portion_g: d.portion || (d.base !== 100 ? d.base : null),
    category: d.category,
  };
}

function toFoodView(f: {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  portion_g: number | null;
  category: string;
}): FoodView {
  return {
    id: f.id,
    name: f.name,
    kcal: Number(f.kcal),
    protein: Number(f.protein),
    carbs: Number(f.carbs),
    fat: Number(f.fat),
    portion: f.portion_g == null ? null : Number(f.portion_g),
    category: isFoodCategory(f.category) ? f.category : "other",
    mine: true,
  };
}

/**
 * Crea un alimento propio. Desde el buscador de una comida no se revalida (la hoja sigue abierta
 * con su lista local); desde la pantalla Alimentos sí (`refresh`), para que Comida lo vea.
 */
export async function createFood(input: unknown, opts?: { refresh?: boolean }): Promise<ActionResult<{ food: FoodView }>> {
  const parsed = foodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("foods")
    .insert({
      ...foodRow(parsed.data),
      owner_id: userId,
      source: parsed.data.barcode ? "openfoodfacts" : "user",
      barcode: parsed.data.barcode ?? null,
    })
    .select("id, name, kcal, protein, carbs, fat, portion_g, category")
    .single();
  if (error || !data) return { ok: false, error: "No hemos podido crear el alimento. Inténtalo de nuevo." };
  if (opts?.refresh) revalidatePath("/", "layout");
  return { ok: true, food: toFoodView(data) };
}

export async function updateFood(
  id: string,
  input: unknown,
  updateEntries: boolean,
): Promise<ActionResult<{ food: FoodView; updated: number }>> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Alimento no válido." };
  const parsed = foodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("foods")
    .update(foodRow(parsed.data))
    .eq("id", id)
    .eq("owner_id", userId)
    .select("id, name, kcal, protein, carbs, fat, portion_g, category")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "No hemos podido guardar el alimento." };
  const food = toFoodView(data);

  let updated = 0;
  if (updateEntries) {
    // Recalcula los registros que usan este alimento con sus gramos.
    const { data: entries } = await supabase
      .from("food_entries")
      .select("id, grams")
      .eq("user_id", userId)
      .eq("food_id", id)
      .gt("grams", 0)
      .limit(2000);
    for (const e of entries ?? []) {
      const v = macrosForGrams(food, Number(e.grams));
      const { error: upErr } = await supabase
        .from("food_entries")
        .update({ name: food.name, ...v })
        .eq("id", e.id)
        .eq("user_id", userId);
      if (!upErr) updated++;
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, food, updated };
}

/** Cuántos registros de comida del usuario usan un alimento (aviso antes de borrarlo). */
export async function countFoodUses(id: string): Promise<ActionResult<{ count: number }>> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Alimento no válido." };
  const { supabase, userId } = await requireUser();
  const { count, error } = await supabase
    .from("food_entries")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("food_id", id);
  if (error) return { ok: false, error: GENERIC };
  return { ok: true, count: count ?? 0 };
}

export async function deleteFood(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Alimento no válido." };
  const { supabase, userId } = await requireUser();
  // Los registros que lo usaban se conservan (food_id pasa a null).
  const { data, error } = await supabase.from("foods").delete().eq("id", id).eq("owner_id", userId).select("id");
  if (error || !data?.length) return { ok: false, error: "No hemos podido eliminar el alimento." };
  return done();
}

// ─────────────────────────────────────────────
// Objetivos y plan por comidas (Ajustes)
// ─────────────────────────────────────────────

export async function saveGoals(input: unknown): Promise<ActionResult> {
  const parsed = goalsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("nutrition_goals")
    .upsert({ user_id: userId, ...goalsRow(parsed.data), updated_by: userId, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: GENERIC };
  revalidatePath("/", "layout");
  return done();
}

export async function saveMealPlan(input: unknown): Promise<ActionResult> {
  const parsed = mealPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { name, meals } = parsed.data;
  const { supabase, userId } = await requireUser();

  const { data: active } = await supabase
    .from("meal_plans")
    .select("id")
    .eq("client_id", userId)
    .eq("active", true)
    .maybeSingle();

  let planId = active?.id;
  if (planId) {
    const { error } = await supabase.from("meal_plans").update({ name: name || "Mi plan" }).eq("id", planId);
    if (error) return { ok: false, error: GENERIC };
  } else {
    // Igual que con las rutinas: id generado aquí e insert sin RETURNING, porque la política
    // de lectura (can_view_plan) no ve la fila nueva dentro de la misma sentencia.
    planId = randomUUID();
    const { error } = await supabase
      .from("meal_plans")
      .insert({ id: planId, client_id: userId, created_by: userId, name: name || "Mi plan", active: true });
    if (error) return { ok: false, error: GENERIC };
  }

  const options = await resolvePlanOptions(supabase, meals);
  const { error } = await supabase.from("meal_plan_items").upsert(
    MEALS.map((m) => ({
      plan_id: planId!,
      meal: m,
      kcal: meals[m].kcal,
      protein: meals[m].protein,
      carbs: meals[m].carbs,
      fat: meals[m].fat,
      protein_min: meals[m].proteinMin,
      items: meals[m].items.filter(Boolean),
      note: meals[m].note || null,
      options: options[m],
    })),
    { onConflict: "plan_id,meal" },
  );
  if (error) return { ok: false, error: GENERIC };
  revalidatePath("/", "layout");
  return done();
}

/** Desactiva el plan: vuelve el reparto automático 20/40/40. El plan se conserva desactivado. */
export async function clearMealPlan(): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("meal_plans")
    .update({ active: false })
    .eq("client_id", userId)
    .eq("active", true);
  if (error) return { ok: false, error: GENERIC };
  revalidatePath("/", "layout");
  return done();
}
