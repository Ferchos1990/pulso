"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { checkGoals } from "@/lib/goals-server";
import { trackDistance, type TrackPoint } from "@/lib/logic/activity";
import { DUP_START_MS, isDuplicateActivity } from "@/lib/logic/track-import";
import { madridToIso } from "@/lib/logic/dates";
import {
  activityNotesSchema,
  firstError,
  importCheckSchema,
  importedActivitySchema,
  manualActivitySchema,
  recordedActivitySchema,
} from "@/lib/validation/activity";

export type ActionResult<T = object> =
  ({ ok: true } & T) | { ok: false; error: string };

const GENERIC =
  "No hemos podido guardar la actividad. Revisa tu conexión e inténtalo de nuevo.";
const FUTURE = "La fecha no puede ser futura.";

function refresh() {
  revalidatePath("/", "layout");
}

/** Guarda una actividad grabada con GPS. La distancia se recalcula aquí a partir del recorrido. */
export async function saveRecordedActivity(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const parsed = recordedActivitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const a = parsed.data;
  if (Date.parse(a.startedAt) > Date.now() + 60_000)
    return { ok: false, error: FUTURE };
  const track = a.track as TrackPoint[];
  const { supabase, userId } = await requireUser();
  const id = randomUUID();
  const { error } = await supabase.from("activities").insert({
    id,
    user_id: userId,
    sport: a.sport,
    started_at: new Date(a.startedAt).toISOString(),
    duration_seconds: a.durationSeconds,
    distance_m: Math.round(trackDistance(track)),
    track: track.length ? track : null,
    notes: a.notes || null,
    source: "gps",
  });
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["frequency", "distance"]);
  refresh();
  return { ok: true, id };
}

type DB = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Actividades del usuario que empiezan cerca (±1 min) de alguna de las horas dadas. */
async function nearbyActivities(supabase: DB, userId: string, starts: number[]) {
  const min = Math.min(...starts) - DUP_START_MS;
  const max = Math.max(...starts) + DUP_START_MS;
  const { data, error } = await supabase
    .from("activities")
    .select("id, started_at, duration_seconds")
    .eq("user_id", userId)
    .gte("started_at", new Date(min).toISOString())
    .lte("started_at", new Date(max).toISOString())
    .limit(2000);
  if (error) return null;
  return (data ?? []).map((a) => ({ id: a.id, startedAt: a.started_at, durationSeconds: a.duration_seconds }));
}

/**
 * Antes de importar: para cada archivo, la actividad ya guardada que parece la misma (misma hora
 * de inicio y duración parecida), o null.
 */
export async function checkImportDuplicates(input: unknown): Promise<ActionResult<{ duplicates: (string | null)[] }>> {
  const parsed = importCheckSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const existing = await nearbyActivities(supabase, userId, parsed.data.map((x) => Date.parse(x.startedAt)));
  if (!existing) return { ok: false, error: "No hemos podido comprobar si ya la tenías. Revisa tu conexión." };
  return { ok: true, duplicates: parsed.data.map((x) => existing.find((e) => isDuplicateActivity(x, e))?.id ?? null) };
}

/**
 * Guarda una actividad importada de un archivo GPX/TCX (origen «archivo»). El recorrido ya viene
 * filtrado del dispositivo; aquí se valida, se recalcula la distancia y se vuelve a comprobar que
 * no esté repetida.
 */
export async function saveImportedActivity(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = importedActivitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const a = parsed.data;
  if (Date.parse(a.startedAt) > Date.now() + 60_000) return { ok: false, error: FUTURE };
  const { supabase, userId } = await requireUser();
  const existing = await nearbyActivities(supabase, userId, [Date.parse(a.startedAt)]);
  if (!existing) return { ok: false, error: GENERIC };
  if (existing.some((e) => isDuplicateActivity(a, e))) return { ok: false, error: "Ya tienes esta actividad guardada." };
  const track = a.track as TrackPoint[];
  const id = randomUUID();
  const { error } = await supabase.from("activities").insert({
    id,
    user_id: userId,
    sport: a.sport,
    started_at: new Date(a.startedAt).toISOString(),
    duration_seconds: a.durationSeconds,
    distance_m: Math.round(trackDistance(track)),
    elevation_gain_m: a.elevationGainM,
    track,
    notes: a.notes || null,
    source: "file",
  });
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["frequency", "distance"]);
  refresh();
  return { ok: true, id };
}

/** Crea (sin GPS o de un día pasado) o edita una actividad. Al editar se conserva el recorrido. */
export async function saveManualActivity(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const parsed = manualActivitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const a = parsed.data;
  const startedAt = madridToIso(a.date, a.time || "12:00");
  if (!startedAt) return { ok: false, error: "Revisa la fecha y la hora." };
  if (Date.parse(startedAt) > Date.now() + 60_000)
    return { ok: false, error: FUTURE };
  const row = {
    sport: a.sport,
    started_at: startedAt,
    duration_seconds: Math.round(a.minutes * 60),
    distance_m: Math.round(a.km * 1000),
    notes: a.notes || null,
  };
  const { supabase, userId } = await requireUser();
  if (a.id) {
    const { data, error } = await supabase
      .from("activities")
      .update(row)
      .eq("id", a.id)
      .eq("user_id", userId)
      .select("id");
    if (error || !data?.length) return { ok: false, error: GENERIC };
    await checkGoals(supabase, userId, ["frequency", "distance"]);
    refresh();
    return { ok: true, id: a.id };
  }
  const id = randomUUID();
  const { error } = await supabase
    .from("activities")
    .insert({ ...row, id, user_id: userId });
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, ["frequency", "distance"]);
  refresh();
  return { ok: true, id };
}

export async function saveActivityNotes(input: unknown): Promise<ActionResult> {
  const parsed = activityNotesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("activities")
    .update({ notes: parsed.data.notes || null })
    .eq("id", parsed.data.id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length)
    return { ok: false, error: "No hemos podido guardar las notas." };
  refresh();
  return { ok: true };
}

export async function deleteActivity(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, error: "Actividad no válida." };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("activities")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length)
    return { ok: false, error: "No hemos podido borrar la actividad." };
  refresh();
  return { ok: true };
}
