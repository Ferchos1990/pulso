"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { madridToday } from "@/lib/logic/dates";
import { isFoodCategory, macrosForGrams, MEALS, per100FromBase } from "@/lib/logic/nutrition";
import {
  addFoodEntrySchema,
  firstError,
  foodSchema,
  goalsRow,
  goalsSchema,
  markSchema,
  mealPlanSchema,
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

export async function createFood(input: unknown): Promise<ActionResult<{ food: FoodView }>> {
  const parsed = foodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("foods")
    .insert({ ...foodRow(parsed.data), owner_id: userId, source: "user" })
    .select("id, name, kcal, protein, carbs, fat, portion_g, category")
    .single();
  if (error || !data) return { ok: false, error: "No hemos podido crear el alimento. Inténtalo de nuevo." };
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
