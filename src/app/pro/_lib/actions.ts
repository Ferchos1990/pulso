"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireProSession } from "@/lib/auth/pro";
import { madridToday } from "@/lib/logic/dates";
import { MEALS } from "@/lib/logic/nutrition";
import { bodyEntrySchema, bodyRow } from "@/lib/validation/body";
import { goalsRow, goalsSchema, mealPlanSchema } from "@/lib/validation/nutrition";
import { resolvePlanOptions } from "@/lib/meal-options-server";
import { assignSchema, clientIdSchema, commentSchema, firstError, noteSchema } from "@/lib/validation/pro";
import { routineSchema } from "@/lib/validation/training";
import { replaceRoutineItems } from "./routines";

/*
 * Acciones del panel profesional. Todas usan la sesión del profesional (requireProSession exige
 * MFA verificada) y nunca la clave de servicio: los permisos los decide la base de datos (RLS y
 * pro_can). Aquí solo se valida la entrada y se traducen los errores al español.
 */

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GENERIC = "No hemos podido guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";
const NO_ASSIGN_TRAINING = "Este cliente no te permite asignarle rutinas.";
const NO_ASSIGN_NUTRITION = "Este cliente no te permite fijar sus objetivos ni su plan por comidas.";
const NO_BODY = "Este cliente no comparte el bloque Cuerpo contigo.";
const uuid = z.uuid();

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

async function forClient(clientId: string) {
  if (!clientIdSchema.safeParse(clientId).success) return null;
  return requireProSession();
}

/** ¿Tiene el profesional este permiso del cliente ahora mismo? (para dar un error claro; RLS lo vuelve a exigir). */
async function can(
  supabase: Awaited<ReturnType<typeof requireProSession>>["supabase"],
  clientId: string,
  scope: "body" | "assign_training" | "assign_nutrition" | "any",
) {
  const { data } = await supabase.rpc("pro_can", { p_client: clientId, p_scope: scope });
  return data === true;
}

function refresh(clientId?: string) {
  revalidatePath(clientId ? `/pro/clientes/${clientId}` : "/pro", "layout");
}

// ─────────────────────────────────────────────
// Rutinas del cliente
// ─────────────────────────────────────────────

export async function saveClientRoutine(clientId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = routineSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { supabase, userId } = s;
  if (!(await can(supabase, clientId, "assign_training"))) return fail(NO_ASSIGN_TRAINING);
  const { id, name, items } = parsed.data;

  let routineId = id;
  let oldIds: string[] = [];
  let created = false;
  if (routineId) {
    const { data: r } = await supabase
      .from("routines")
      .select("id, owner_id")
      .eq("id", routineId)
      .eq("client_id", clientId)
      .maybeSingle();
    if (!r) return fail("No encontramos esa rutina.");
    if (r.owner_id !== userId) return fail("Esta rutina la creó el cliente: solo puedes editar las que le asignaste tú.");
    const { error } = await supabase.from("routines").update({ name }).eq("id", routineId);
    if (error) return fail(GENERIC);
    const { data: old } = await supabase.from("routine_items").select("id").eq("routine_id", routineId);
    oldIds = (old ?? []).map((o) => o.id);
  } else {
    // id generado aquí e insert sin RETURNING (ver docs/03, notas de H3).
    routineId = randomUUID();
    const { error } = await supabase
      .from("routines")
      .insert({ id: routineId, name, owner_id: userId, client_id: clientId, is_template: false });
    if (error) return fail(NO_ASSIGN_TRAINING);
    created = true;
  }

  if (!(await replaceRoutineItems(supabase, routineId, items, oldIds))) {
    if (created) await supabase.from("routines").delete().eq("id", routineId);
    return fail(GENERIC);
  }
  refresh(clientId);
  return { ok: true, id: routineId };
}

export async function deleteClientRoutine(clientId: string, id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Rutina no válida.");
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  // RLS (can_edit_routine): solo las que creó él y con permiso de asignar. Los entrenos del cliente se conservan.
  const { data, error } = await s.supabase
    .from("routines")
    .delete()
    .eq("id", id)
    .eq("client_id", clientId)
    .eq("owner_id", s.userId)
    .select("id");
  if (error || !data?.length) return fail("No hemos podido borrar la rutina. Comprueba que el cliente te permite asignarle rutinas.");
  refresh(clientId);
  return { ok: true };
}

// ─────────────────────────────────────────────
// Plantillas
// ─────────────────────────────────────────────

export async function saveTemplate(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = routineSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const { supabase, userId } = await requireProSession();
  const { id, name, items } = parsed.data;

  let routineId = id;
  let oldIds: string[] = [];
  let created = false;
  if (routineId) {
    const { data, error } = await supabase
      .from("routines")
      .update({ name })
      .eq("id", routineId)
      .eq("owner_id", userId)
      .eq("is_template", true)
      .select("id");
    if (error || !data?.length) return fail("No encontramos esa plantilla.");
    const { data: old } = await supabase.from("routine_items").select("id").eq("routine_id", routineId);
    oldIds = (old ?? []).map((o) => o.id);
  } else {
    routineId = randomUUID();
    const { error } = await supabase
      .from("routines")
      .insert({ id: routineId, name, owner_id: userId, client_id: null, is_template: true });
    if (error) return fail(GENERIC);
    created = true;
  }
  if (!(await replaceRoutineItems(supabase, routineId, items, oldIds))) {
    if (created) await supabase.from("routines").delete().eq("id", routineId);
    return fail(GENERIC);
  }
  revalidatePath("/pro/plantillas", "layout");
  return { ok: true, id: routineId };
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Plantilla no válida.");
  const { supabase, userId } = await requireProSession();
  // Las rutinas ya asignadas no se tocan (source_routine_id pasa a null).
  const { data, error } = await supabase
    .from("routines")
    .delete()
    .eq("id", id)
    .eq("owner_id", userId)
    .eq("is_template", true)
    .select("id");
  if (error || !data?.length) return fail("No hemos podido borrar la plantilla.");
  revalidatePath("/pro/plantillas", "layout");
  return { ok: true };
}

/** Copia la plantilla en una rutina para cada cliente que lo permita (assign_routine_template). */
export async function assignTemplate(input: unknown): Promise<ActionResult<{ assigned: number; skipped: number }>> {
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const { supabase } = await requireProSession();
  const clientIds = [...new Set(parsed.data.clientIds)];
  const { data, error } = await supabase.rpc("assign_routine_template", {
    p_template: parsed.data.templateId,
    p_clients: clientIds,
  });
  if (error) return fail(error.message === "template_not_found" ? "No encontramos esa plantilla." : GENERIC);
  const assigned = Number(data ?? 0);
  refresh();
  return { ok: true, assigned, skipped: clientIds.length - assigned };
}

// ─────────────────────────────────────────────
// Objetivos y plan por comidas del cliente
// ─────────────────────────────────────────────

export async function saveClientGoals(clientId: string, input: unknown): Promise<ActionResult> {
  const parsed = goalsSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  // update (no upsert): la fila existe desde el registro y el profesional no puede insertar (goals_insert).
  const { data, error } = await s.supabase
    .from("nutrition_goals")
    .update({ ...goalsRow(parsed.data), updated_by: s.userId, updated_at: new Date().toISOString() })
    .eq("user_id", clientId)
    .select("user_id");
  if (error || !data?.length) return fail(NO_ASSIGN_NUTRITION);
  refresh(clientId);
  return { ok: true };
}

export async function saveClientMealPlan(clientId: string, input: unknown): Promise<ActionResult> {
  const parsed = mealPlanSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { supabase, userId } = s;
  if (!(await can(supabase, clientId, "assign_nutrition"))) return fail(NO_ASSIGN_NUTRITION);
  const { name, meals } = parsed.data;

  const { data: active } = await supabase
    .from("meal_plans")
    .select("id")
    .eq("client_id", clientId)
    .eq("active", true)
    .maybeSingle();
  let planId = active?.id;
  if (planId) {
    // El plan pasa a figurar como del profesional que lo ha fijado.
    const { error } = await supabase
      .from("meal_plans")
      .update({ name: name || "Plan de tu profesional", created_by: userId })
      .eq("id", planId);
    if (error) return fail(GENERIC);
  } else {
    planId = randomUUID();
    const { error } = await supabase
      .from("meal_plans")
      .insert({ id: planId, client_id: clientId, created_by: userId, name: name || "Plan de tu profesional", active: true });
    if (error) return fail(NO_ASSIGN_NUTRITION);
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
  if (error) return fail(GENERIC);
  refresh(clientId);
  return { ok: true };
}

export async function clearClientMealPlan(clientId: string): Promise<ActionResult> {
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { data, error } = await s.supabase
    .from("meal_plans")
    .update({ active: false })
    .eq("client_id", clientId)
    .eq("active", true)
    .select("id");
  if (error || !data?.length) return fail(NO_ASSIGN_NUTRITION);
  refresh(clientId);
  return { ok: true };
}

// ─────────────────────────────────────────────
// Mediciones en consulta
// ─────────────────────────────────────────────

export async function saveClientBodyEntry(clientId: string, input: unknown): Promise<ActionResult> {
  const parsed = bodyEntrySchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const e = parsed.data;
  if (e.date > madridToday()) return fail("La fecha no puede ser futura.");
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const row = bodyRow(e);
  if (e.id) {
    // Solo las mediciones que registró él (RLS body_update) y mientras comparta Cuerpo.
    const { data, error } = await s.supabase
      .from("body_measurements")
      .update(row)
      .eq("id", e.id)
      .eq("user_id", clientId)
      .eq("created_by", s.userId)
      .select("id");
    if (error || !data?.length) return fail("Solo puedes editar las mediciones que registraste tú en consulta.");
  } else {
    const { error } = await s.supabase
      .from("body_measurements")
      .insert({ ...row, user_id: clientId, created_by: s.userId });
    if (error) return fail(NO_BODY);
  }
  refresh(clientId);
  return { ok: true };
}

export async function deleteClientBodyEntry(clientId: string, id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Registro no válido.");
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { data, error } = await s.supabase
    .from("body_measurements")
    .delete()
    .eq("id", id)
    .eq("user_id", clientId)
    .eq("created_by", s.userId)
    .select("id");
  if (error || !data?.length) return fail("Solo puedes borrar las mediciones que registraste tú en consulta.");
  refresh(clientId);
  return { ok: true };
}

// ─────────────────────────────────────────────
// Notas privadas y comentarios
// ─────────────────────────────────────────────

export async function saveNote(clientId: string, input: unknown): Promise<ActionResult> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { id, body } = parsed.data;
  if (id) {
    const { data, error } = await s.supabase
      .from("pro_notes")
      .update({ body })
      .eq("id", id)
      .eq("pro_id", s.userId)
      .eq("client_id", clientId)
      .select("id");
    if (error || !data?.length) return fail(GENERIC);
  } else {
    const { error } = await s.supabase.from("pro_notes").insert({ pro_id: s.userId, client_id: clientId, body });
    if (error) return fail(GENERIC);
  }
  refresh(clientId);
  return { ok: true };
}

export async function deleteNote(clientId: string, id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Nota no válida.");
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { data, error } = await s.supabase.from("pro_notes").delete().eq("id", id).eq("pro_id", s.userId).select("id");
  if (error || !data?.length) return fail("No hemos podido borrar la nota.");
  refresh(clientId);
  return { ok: true };
}

export async function sendComment(clientId: string, input: unknown): Promise<ActionResult> {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { error } = await s.supabase.from("comments").insert({
    client_id: clientId,
    author_id: s.userId,
    pro_id: s.userId,
    target_type: "general",
    body: parsed.data.body,
  });
  if (error) return fail("No hemos podido enviar el comentario. Comprueba que el vínculo sigue activo.");
  refresh(clientId);
  return { ok: true };
}

export async function deleteComment(clientId: string, id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Comentario no válido.");
  const s = await forClient(clientId);
  if (!s) return fail("Cliente no válido.");
  const { data, error } = await s.supabase
    .from("comments")
    .delete()
    .eq("id", id)
    .eq("author_id", s.userId)
    .select("id");
  if (error || !data?.length) return fail("No hemos podido borrar el comentario.");
  refresh(clientId);
  return { ok: true };
}
