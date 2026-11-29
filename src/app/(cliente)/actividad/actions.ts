"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { trackDistance, type TrackPoint } from "@/lib/logic/activity";
import { madridToIso } from "@/lib/logic/dates";
import {
  activityNotesSchema,
  firstError,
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
  });
  if (error) return { ok: false, error: GENERIC };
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
    refresh();
    return { ok: true, id: a.id };
  }
  const id = randomUUID();
  const { error } = await supabase
    .from("activities")
    .insert({ ...row, id, user_id: userId });
  if (error) return { ok: false, error: GENERIC };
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
