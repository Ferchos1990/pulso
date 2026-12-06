"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireProSession } from "@/lib/auth/pro";
import { requireUser } from "@/lib/auth/session";
import { insertEntries } from "@/lib/food-entries-server";
import { checkGoals } from "@/lib/goals-server";
import { addDays, madridToday, startOfWeekKey } from "@/lib/logic/dates";
import { batchPortion, copyWeek, foodsToJson, parseFoods, withGrams } from "@/lib/logic/meal-prep";
import { MEAL_LABEL } from "@/lib/logic/nutrition";
import { resolveFoods } from "@/lib/meal-prep-server";
import { batchSchema, firstError, followSchema, slotIdSchema, slotKeySchema, slotSchema, weekSchema } from "@/lib/validation/meal-prep";

/*
 * Meal prep (tanda 7). Las acciones de planificar sirven al cliente (clientId = null) y a su
 * profesional (clientId = id del cliente; el panel las usa con .bind). El profesional necesita
 * MFA y el permiso de asignar nutrición: aquí se comprueba para dar un error claro, y la base de
 * datos lo vuelve a exigir (RLS con pro_can). Responder («Cumplí», «Comí otra cosa») es solo del
 * cliente. Nunca se usa la clave de servicio.
 */

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GENERIC = "No hemos podido guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";
const NO_ASSIGN = "Este cliente no te permite proponerle su meal prep (permiso de asignar nutrición).";
const uuid = z.uuid();

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function done<T extends object>(extra?: T): ActionResult<T> {
  revalidatePath("/", "layout");
  return { ok: true, ...(extra as T) };
}

/** Sesión de quien planifica: el propio cliente o su profesional con permiso de asignar nutrición. */
async function planner(clientId: string | null) {
  if (clientId === null) {
    const s = await requireUser();
    return { supabase: s.supabase, actorId: s.userId, clientId: s.userId, pro: false };
  }
  if (!uuid.safeParse(clientId).success) return null;
  const s = await requireProSession();
  const { data } = await s.supabase.rpc("pro_can", { p_client: clientId, p_scope: "assign_nutrition" });
  if (data !== true) return null;
  return { supabase: s.supabase, actorId: s.userId, clientId, pro: true };
}

type Planner = NonNullable<Awaited<ReturnType<typeof planner>>>;

// ─────────────────────────────────────────────
// Lotes
// ─────────────────────────────────────────────

export async function saveBatch(clientId: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const { id, name, servings } = parsed.data;
  const ingredients = await resolveFoods(p.supabase, parsed.data.ingredients);

  if (!id) {
    const newId = crypto.randomUUID();
    const { error } = await p.supabase
      .from("prep_batches")
      .insert({ id: newId, user_id: p.clientId, created_by: p.actorId, name, servings, ingredients });
    if (error) return fail(p.pro ? NO_ASSIGN : GENERIC);
    return done({ id: newId });
  }

  const { data, error } = await p.supabase
    .from("prep_batches")
    .update({ name, servings, ingredients })
    .eq("id", id)
    .eq("user_id", p.clientId)
    .select("id");
  if (error || !data?.length) return fail(p.pro ? "Solo puedes cambiar los lotes que propusiste tú." : GENERIC);
  await refreshPlannedSlots(p, id, { name, servings, ingredients: parseFoods(ingredients) });
  return done({ id });
}

/**
 * Tras editar un lote, las tomas de hoy en adelante que lo usan y aún no se han respondido se
 * actualizan con los nuevos ingredientes. Lo pasado y lo respondido no cambia (historial).
 */
async function refreshPlannedSlots(p: Planner, batchId: string, batch: Parameters<typeof batchPortion>[0] & { name: string }) {
  const { data } = await p.supabase
    .from("prep_slots")
    .select("id, servings, prep_answers(status)")
    .eq("user_id", p.clientId)
    .eq("batch_id", batchId)
    .gte("day", madridToday());
  for (const s of data ?? []) {
    const answered = Array.isArray(s.prep_answers) ? s.prep_answers.length > 0 : !!s.prep_answers;
    if (answered) continue;
    await p.supabase
      .from("prep_slots")
      .update({ name: batch.name, foods: foodsToJson(batchPortion(batch, Number(s.servings))) })
      .eq("id", s.id);
  }
}

export async function duplicateBatch(clientId: string | null, id: string): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(id).success) return fail("Lote no válido.");
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const { data: b } = await p.supabase
    .from("prep_batches")
    .select("name, servings, ingredients")
    .eq("id", id)
    .eq("user_id", p.clientId)
    .maybeSingle();
  if (!b) return fail("Ese lote ya no existe. Recarga la pantalla.");
  const newId = crypto.randomUUID();
  const { error } = await p.supabase.from("prep_batches").insert({
    id: newId,
    user_id: p.clientId,
    created_by: p.actorId,
    name: `${b.name} (copia)`.slice(0, 80),
    servings: b.servings,
    ingredients: b.ingredients,
  });
  if (error) return fail(GENERIC);
  return done({ id: newId });
}

/** Borra un lote. Las tomas ya planificadas con él se conservan (con sus alimentos). */
export async function deleteBatch(clientId: string | null, id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Lote no válido.");
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const { data, error } = await p.supabase.from("prep_batches").delete().eq("id", id).eq("user_id", p.clientId).select("id");
  if (error || !data?.length) return fail(p.pro ? "Solo puedes borrar los lotes que propusiste tú." : "No hemos podido borrar el lote.");
  return done();
}

// ─────────────────────────────────────────────
// Plan de la semana
// ─────────────────────────────────────────────

/** Planifica una toma (sustituye lo que hubiera): raciones de un lote o una comida suelta. */
export async function setSlot(clientId: string | null, input: unknown): Promise<ActionResult> {
  const parsed = slotSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const d = parsed.data;

  let row: { batch_id: string | null; servings: number; name: string; foods: ReturnType<typeof foodsToJson> };
  if (d.kind === "batch") {
    const { data: b } = await p.supabase
      .from("prep_batches")
      .select("id, name, servings, ingredients")
      .eq("id", d.batchId)
      .eq("user_id", p.clientId)
      .maybeSingle();
    if (!b) return fail("Ese lote ya no existe. Recarga la pantalla.");
    const foods = batchPortion({ servings: b.servings, ingredients: parseFoods(b.ingredients) }, d.servings);
    if (!foods.length) return fail("Ese lote no tiene ingredientes.");
    row = { batch_id: b.id, servings: d.servings, name: b.name, foods: foodsToJson(foods) };
  } else {
    const foods = await resolveFoods(p.supabase, d.foods);
    row = { batch_id: null, servings: 1, name: d.name || foods.map((f) => f.name).slice(0, 3).join(", ").slice(0, 80), foods };
  }

  const { data: existing } = await p.supabase
    .from("prep_slots")
    .select("id")
    .eq("user_id", p.clientId)
    .eq("day", d.day)
    .eq("meal", d.meal)
    .maybeSingle();
  if (existing) {
    const { data, error } = await p.supabase.from("prep_slots").update(row).eq("id", existing.id).select("id");
    if (error || !data?.length) return fail(p.pro ? "El cliente ya respondió a esa toma: no se puede cambiar." : GENERIC);
  } else {
    const { error } = await p.supabase
      .from("prep_slots")
      .insert({ user_id: p.clientId, created_by: p.actorId, day: d.day, meal: d.meal, ...row });
    if (error) return fail(GENERIC);
  }
  return done();
}

export async function clearSlot(clientId: string | null, input: unknown): Promise<ActionResult> {
  const parsed = slotKeySchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const { data, error } = await p.supabase
    .from("prep_slots")
    .delete()
    .eq("user_id", p.clientId)
    .eq("day", parsed.data.day)
    .eq("meal", parsed.data.meal)
    .select("id");
  if (error || !data?.length) return fail(p.pro ? "El cliente ya respondió a esa toma: no se puede quitar." : "No hemos podido quitarla.");
  return done();
}

/** Copia la semana anterior en las tomas vacías de esta semana. */
export async function copyPreviousWeek(clientId: string | null, input: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = weekSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const monday = startOfWeekKey(parsed.data.day);
  const { data } = await p.supabase
    .from("prep_slots")
    .select("day, meal, batch_id, servings, name, foods")
    .eq("user_id", p.clientId)
    .gte("day", addDays(monday, -7))
    .lte("day", addDays(monday, 6));
  const rows = data ?? [];
  const prev = rows.filter((s) => s.day < monday);
  if (!prev.length) return fail("La semana anterior no tiene nada planificado.");
  const copies = copyWeek(prev, rows.filter((s) => s.day >= monday));
  if (!copies.length) return fail("Esta semana ya tiene planificadas esas tomas.");
  // Si un lote se borró, la toma se copia como comida suelta (con sus alimentos).
  const batchIds = [...new Set(copies.map((c) => c.batch_id).filter((x): x is string => !!x))];
  const alive = new Set<string>();
  if (batchIds.length) {
    const { data: b } = await p.supabase.from("prep_batches").select("id").in("id", batchIds);
    for (const x of b ?? []) alive.add(x.id);
  }
  const { error } = await p.supabase.from("prep_slots").insert(
    copies.map((c) => ({
      user_id: p.clientId,
      created_by: p.actorId,
      day: c.day,
      meal: c.meal,
      batch_id: c.batch_id && alive.has(c.batch_id) ? c.batch_id : null,
      servings: Number(c.servings),
      name: c.name,
      foods: c.foods,
    })),
  );
  if (error) return fail(GENERIC);
  return done({ count: copies.length });
}

/** Vacía la semana. Lo que el cliente ya respondió se conserva (es su historial). */
export async function clearWeek(clientId: string | null, input: unknown): Promise<ActionResult<{ count: number; kept: number }>> {
  const parsed = weekSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const p = await planner(clientId);
  if (!p) return fail(NO_ASSIGN);
  const monday = startOfWeekKey(parsed.data.day);
  const { data } = await p.supabase
    .from("prep_slots")
    .select("id, prep_answers(status)")
    .eq("user_id", p.clientId)
    .gte("day", monday)
    .lte("day", addDays(monday, 6));
  const answered = (s: { prep_answers: unknown }) => (Array.isArray(s.prep_answers) ? s.prep_answers.length > 0 : !!s.prep_answers);
  const ids = (data ?? []).filter((s) => !answered(s)).map((s) => s.id);
  let count = 0;
  if (ids.length) {
    const { data: del, error } = await p.supabase.from("prep_slots").delete().in("id", ids).select("id");
    if (error) return fail(GENERIC);
    count = del?.length ?? 0;
  }
  return done({ count, kept: (data?.length ?? 0) - count });
}

// ─────────────────────────────────────────────
// En el día a día (solo el cliente)
// ─────────────────────────────────────────────

/** «Cumplí el meal prep»: anota los alimentos de esa toma (con la cantidad ajustada) y lo marca. */
export async function followSlot(input: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = followSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const { supabase, userId } = await requireUser();
  const { data: s } = await supabase
    .from("prep_slots")
    .select("id, day, meal, foods, prep_answers(status)")
    .eq("id", parsed.data.slotId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!s) return fail("Esa toma ya no está planificada. Recarga la pantalla.");
  if (s.day > madridToday()) return fail("No puedes anotar comidas de días que aún no han llegado.");
  const answer = Array.isArray(s.prep_answers) ? s.prep_answers[0] : s.prep_answers;
  if (answer?.status === "followed") return fail(`Ya anotaste el meal prep de ${MEAL_LABEL[s.meal as "lunch"].toLowerCase()}.`);
  // Los alimentos salen de lo planificado guardado; el navegador solo puede cambiar los gramos.
  const foods = parsed.data.grams ? withGrams(parseFoods(s.foods), parsed.data.grams) : parseFoods(s.foods);
  if (!foods.length) return fail("Indica la cantidad de algún alimento.");
  const ok = await insertEntries(
    supabase,
    userId,
    s.day,
    s.meal,
    foods.map((f) => ({ name: f.name, food_id: f.foodId, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })),
  );
  if (!ok) return fail(GENERIC);
  const { error } = await supabase
    .from("prep_answers")
    .upsert({ slot_id: s.id, user_id: userId, status: "followed", answered_at: new Date().toISOString() });
  if (error) return fail(GENERIC);
  await checkGoals(supabase, userId, ["nutrition"]);
  return done({ count: foods.length });
}

/** «Comí otra cosa»: la toma del meal prep queda como no seguida (lo comido se anota aparte). */
export async function skipSlot(input: unknown): Promise<ActionResult> {
  const parsed = slotIdSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const { supabase, userId } = await requireUser();
  const { data: s } = await supabase.from("prep_slots").select("id, day").eq("id", parsed.data.slotId).eq("user_id", userId).maybeSingle();
  if (!s) return fail("Esa toma ya no está planificada. Recarga la pantalla.");
  if (s.day > madridToday()) return fail("Aún no ha llegado ese día.");
  const { error } = await supabase
    .from("prep_answers")
    .upsert({ slot_id: s.id, user_id: userId, status: "skipped", answered_at: new Date().toISOString() });
  if (error) return fail(GENERIC);
  return done();
}

/** Deshacer la respuesta (no borra lo anotado en la toma). */
export async function resetSlotAnswer(input: unknown): Promise<ActionResult> {
  const parsed = slotIdSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("prep_answers").delete().eq("slot_id", parsed.data.slotId).eq("user_id", userId);
  if (error) return fail(GENERIC);
  return done();
}
