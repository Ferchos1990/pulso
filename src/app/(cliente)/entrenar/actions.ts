"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { checkGoals } from "@/lib/goals-server";
import { isDayKey, startOfWeekKey } from "@/lib/logic/dates";
import type { LoggedSet } from "@/lib/logic/training";
import {
  exerciseSchema,
  firstError,
  routineSchema,
  workoutSchema,
  type MuscleGroup,
} from "@/lib/validation/training";
import { getLastSets } from "./data";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GENERIC = "No hemos podido guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";
const uuid = z.uuid();

// ─────────────────────────────────────────────
// Ejercicios
// ─────────────────────────────────────────────

export async function createExercise(input: {
  name: string;
  muscleGroup: string;
}): Promise<ActionResult<{ exercise: { id: string; name: string; muscleGroup: MuscleGroup; custom: true } }>> {
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("exercises")
    .insert({ name: parsed.data.name, muscle_group: parsed.data.muscleGroup, owner_id: userId })
    .select("id, name, muscle_group")
    .single();
  if (error || !data) return { ok: false, error: "No hemos podido crear el ejercicio. Inténtalo de nuevo." };
  return {
    ok: true,
    exercise: { id: data.id, name: data.name, muscleGroup: data.muscle_group as MuscleGroup, custom: true },
  };
}

// ─────────────────────────────────────────────
// Rutinas
// ─────────────────────────────────────────────

export async function saveRoutine(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = routineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { id, name, items } = parsed.data;
  const { supabase, userId } = await requireUser();

  let routineId = id;
  let created = false;
  let oldItemIds: string[] = [];

  if (routineId) {
    const { data: r } = await supabase.from("routines").select("id, owner_id").eq("id", routineId).maybeSingle();
    if (!r) return { ok: false, error: "No encontramos esa rutina." };
    if (r.owner_id !== userId) {
      return { ok: false, error: "Esta rutina te la asignó tu profesional: solo puedes cambiar el descanso durante la sesión." };
    }
    const { error } = await supabase.from("routines").update({ name }).eq("id", routineId);
    if (error) return { ok: false, error: GENERIC };
    const { data: old } = await supabase.from("routine_items").select("id").eq("routine_id", routineId);
    oldItemIds = (old ?? []).map((o) => o.id);
  } else {
    // Rutina propia: la crea y es para uno mismo (client_id = owner_id).
    // El id se genera aquí y se inserta sin RETURNING: la política de lectura (can_view_routine)
    // no ve la fila nueva dentro de la misma sentencia y Postgres rechazaría el insert.
    routineId = randomUUID();
    const { error } = await supabase
      .from("routines")
      .insert({ id: routineId, name, owner_id: userId, client_id: userId, is_template: false });
    if (error) return { ok: false, error: GENERIC };
    created = true;
  }

  // Primero se insertan los ejercicios nuevos y después se borran los antiguos:
  // si algo falla a mitad, la rutina nunca se queda vacía.
  if (items.length) {
    const { error } = await supabase.from("routine_items").insert(
      items.map((it, position) => ({
        routine_id: routineId!,
        position,
        exercise_id: it.exerciseId,
        sets: it.sets,
        reps: it.reps,
        rest_seconds: it.restSeconds,
        superset: it.superset,
        note: it.note,
        alternative: it.alternative,
      })),
    );
    if (error) {
      if (created) await supabase.from("routines").delete().eq("id", routineId);
      return { ok: false, error: GENERIC };
    }
  }
  if (oldItemIds.length) await supabase.from("routine_items").delete().in("id", oldItemIds);

  revalidatePath("/", "layout");
  return { ok: true, id: routineId };
}

export async function deleteRoutine(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Rutina no válida." };
  const { supabase, userId } = await requireUser();
  // Solo las rutinas propias. El historial de entrenos se conserva (routine_id pasa a null).
  const { data, error } = await supabase
    .from("routines")
    .delete()
    .eq("id", id)
    .eq("owner_id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "No hemos podido borrar la rutina." };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Cambiar el descanso durante la sesión lo guarda en la rutina (también en las asignadas). */
export async function updateRoutineRest(routineId: string, exerciseId: string, restSeconds: number): Promise<ActionResult> {
  const parsed = z
    .object({ routineId: uuid, exerciseId: uuid, restSeconds: z.number().int().min(0).max(900) })
    .safeParse({ routineId, exerciseId, restSeconds });
  if (!parsed.success) return { ok: false, error: "Descanso no válido." };
  const { supabase } = await requireUser();
  // RLS: el dueño puede editar su rutina y el cliente puede ajustar el descanso de las asignadas.
  const { error } = await supabase
    .from("routine_items")
    .update({ rest_seconds: parsed.data.restSeconds })
    .eq("routine_id", parsed.data.routineId)
    .eq("exercise_id", parsed.data.exerciseId);
  if (error) return { ok: false, error: "No hemos podido guardar el descanso en la rutina." };
  revalidatePath("/", "layout");
  return { ok: true };
}

// ─────────────────────────────────────────────
// Sesión y entrenos
// ─────────────────────────────────────────────

/** "Anterior": series de la última sesión de cada ejercicio. */
export async function fetchLastSets(
  exerciseIds: string[],
  excludeWorkoutId?: string,
): Promise<Record<string, LoggedSet[]>> {
  const ids = z.array(uuid).max(60).safeParse(exerciseIds);
  if (!ids.success) return {};
  const exclude = excludeWorkoutId && uuid.safeParse(excludeWorkoutId).success ? excludeWorkoutId : undefined;
  const { supabase, userId } = await requireUser();
  return getLastSets(supabase, userId, [...new Set(ids.data)], exclude);
}

export async function saveWorkout(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = workoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const w = parsed.data;
  if (new Date(w.startedAt).getTime() > Date.now() + 60_000) {
    return { ok: false, error: "La fecha no puede ser futura." };
  }
  const { supabase, userId } = await requireUser();

  // Entreno terminado sin conexión que se reenvía: si ya llegó, no se duplica.
  if (w.clientRef && !w.editId) {
    const { data: existing } = await supabase
      .from("workouts")
      .select("id")
      .eq("user_id", userId)
      .eq("client_ref", w.clientRef)
      .maybeSingle();
    if (existing) return { ok: true, id: existing.id };
  }

  // Solo se enlaza la rutina si el usuario puede verla (RLS); si no, se guarda sin ella.
  let routineId: string | null = null;
  if (w.routineId) {
    const { data } = await supabase.from("routines").select("id").eq("id", w.routineId).maybeSingle();
    routineId = data?.id ?? null;
  }

  const row = { name: w.name, routine_id: routineId, started_at: w.startedAt, duration_seconds: w.durationSeconds };
  let workoutId: string;
  let oldSetIds: string[] = [];

  if (w.editId) {
    const { data, error } = await supabase
      .from("workouts")
      .update(row)
      .eq("id", w.editId)
      .eq("user_id", userId)
      .select("id");
    if (error || !data?.length) return { ok: false, error: "No encontramos ese entreno." };
    workoutId = w.editId;
    const { data: old } = await supabase.from("workout_sets").select("id").eq("workout_id", workoutId);
    oldSetIds = (old ?? []).map((s) => s.id);
  } else {
    const { data, error } = await supabase
      .from("workouts")
      .insert({ ...row, user_id: userId, client_ref: w.clientRef ?? null })
      .select("id")
      .single();
    if (error?.code === "23505" && w.clientRef) {
      // Dos envíos a la vez del mismo entreno: el otro ya lo guardó.
      const { data: other } = await supabase.from("workouts").select("id").eq("user_id", userId).eq("client_ref", w.clientRef).maybeSingle();
      if (other) return { ok: true, id: other.id };
    }
    if (error || !data) return { ok: false, error: GENERIC };
    workoutId = data.id;
  }

  const sets = w.exercises.flatMap((e, exPosition) =>
    e.sets.map((s, setIndex) => ({
      workout_id: workoutId,
      exercise_id: e.exerciseId,
      exercise_name: e.name,
      ex_position: exPosition,
      set_index: setIndex,
      kg: s.kg,
      reps: s.reps,
      rpe: s.rpe,
    })),
  );
  const { error: setsError } = await supabase.from("workout_sets").insert(sets);
  if (setsError) {
    // Entreno nuevo: no dejamos un entreno vacío. Edición: las series antiguas siguen intactas.
    if (!w.editId) await supabase.from("workouts").delete().eq("id", workoutId);
    return { ok: false, error: GENERIC };
  }
  if (oldSetIds.length) await supabase.from("workout_sets").delete().in("id", oldSetIds);

  await checkGoals(supabase, userId, ["frequency", "strength"]);
  revalidatePath("/", "layout");
  return { ok: true, id: workoutId };
}

export async function deleteWorkout(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Entreno no válido." };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("workouts")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "No hemos podido borrar el entreno." };
  revalidatePath("/", "layout");
  return { ok: true };
}

// ─────────────────────────────────────────────
// Semanas de descarga (tanda 4)
// ─────────────────────────────────────────────

const mondaySchema = z
  .string()
  .refine(isDayKey, "Fecha no válida.")
  .refine((d) => startOfWeekKey(d) === d, "La semana debe empezar en lunes.");

/** Marca o desmarca una semana (su lunes) como semana de descarga. */
export async function setDeloadWeek(weekStart: string, on: boolean): Promise<ActionResult> {
  const parsed = mondaySchema.safeParse(weekStart);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (typeof on !== "boolean") return { ok: false, error: "Valor no válido." };
  const { supabase, userId } = await requireUser();
  const { error } = on
    ? await supabase.from("deload_weeks").upsert({ user_id: userId, week_start: parsed.data }, { onConflict: "user_id,week_start", ignoreDuplicates: true })
    : await supabase.from("deload_weeks").delete().eq("user_id", userId).eq("week_start", parsed.data);
  if (error) return { ok: false, error: GENERIC };
  revalidatePath("/", "layout");
  return { ok: true };
}
