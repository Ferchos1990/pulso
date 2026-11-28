import "server-only";
import type { RoutineItemView } from "@/app/(cliente)/entrenar/data";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ProRoutine = {
  id: string;
  name: string;
  ownerId: string;
  /** La creó este profesional (para este cliente o como plantilla). */
  mine: boolean;
  sourceId: string | null;
  updatedAt: string;
  items: RoutineItemView[];
};

const SELECT =
  "id, name, owner_id, source_routine_id, updated_at, routine_items(position, exercise_id, sets, reps, rest_seconds, superset, note, alternative, exercises(name))";

type Row = {
  id: string;
  name: string;
  owner_id: string;
  source_routine_id: string | null;
  updated_at: string;
  routine_items: {
    position: number;
    exercise_id: string;
    sets: number;
    reps: string;
    rest_seconds: number;
    superset: string | null;
    note: string | null;
    alternative: string | null;
    exercises: { name: string } | null;
  }[];
};

function toView(r: Row, proId: string): ProRoutine {
  return {
    id: r.id,
    name: r.name,
    ownerId: r.owner_id,
    mine: r.owner_id === proId,
    sourceId: r.source_routine_id,
    updatedAt: r.updated_at,
    items: [...r.routine_items]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        exerciseId: i.exercise_id,
        name: i.exercises?.name ?? "Ejercicio",
        sets: i.sets,
        reps: i.reps,
        restSeconds: i.rest_seconds,
        superset: i.superset,
        note: i.note,
        alternative: i.alternative,
      })),
  };
}

/**
 * Rutinas de un cliente que el profesional puede ver (RLS: las que creó él siempre;
 * las del propio cliente solo si comparte entrenamiento).
 */
export async function getClientRoutines(supabase: Supabase, proId: string, clientId: string): Promise<ProRoutine[]> {
  const { data } = await supabase
    .from("routines")
    .select(SELECT)
    .eq("client_id", clientId)
    .eq("archived", false)
    .order("created_at");
  return ((data ?? []) as unknown as Row[]).map((r) => toView(r, proId));
}

export async function getClientRoutine(supabase: Supabase, proId: string, clientId: string, id: string) {
  const { data } = await supabase.from("routines").select(SELECT).eq("id", id).eq("client_id", clientId).maybeSingle();
  return data ? toView(data as unknown as Row, proId) : null;
}

/** Plantillas del profesional (rutinas sin cliente). */
export async function getTemplates(supabase: Supabase, proId: string): Promise<ProRoutine[]> {
  const { data } = await supabase
    .from("routines")
    .select(SELECT)
    .eq("owner_id", proId)
    .eq("is_template", true)
    .eq("archived", false)
    .order("name");
  return ((data ?? []) as unknown as Row[]).map((r) => toView(r, proId));
}

export async function getTemplate(supabase: Supabase, proId: string, id: string) {
  const { data } = await supabase
    .from("routines")
    .select(SELECT)
    .eq("id", id)
    .eq("owner_id", proId)
    .eq("is_template", true)
    .maybeSingle();
  return data ? toView(data as unknown as Row, proId) : null;
}

/** Nº de rutinas asignadas a partir de cada plantilla (las que siguen siendo del profesional). */
export async function getAssignedCounts(supabase: Supabase, proId: string): Promise<Map<string, string[]>> {
  const { data } = await supabase
    .from("routines")
    .select("source_routine_id, client_id")
    .eq("owner_id", proId)
    .eq("is_template", false)
    .not("source_routine_id", "is", null);
  const out = new Map<string, string[]>();
  for (const r of data ?? []) {
    if (!r.source_routine_id || !r.client_id) continue;
    out.set(r.source_routine_id, [...(out.get(r.source_routine_id) ?? []), r.client_id]);
  }
  return out;
}

/**
 * Sustituye los ejercicios de una rutina: primero inserta los nuevos y después borra los
 * antiguos, para que nunca se quede vacía si algo falla (como en Entrenar).
 */
export async function replaceRoutineItems(
  supabase: Supabase,
  routineId: string,
  items: ParsedItem[],
  oldIds: string[],
): Promise<boolean> {
  if (items.length) {
    const { error } = await supabase.from("routine_items").insert(
      items.map((it, position) => ({
        routine_id: routineId,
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
    if (error) return false;
  }
  if (oldIds.length) await supabase.from("routine_items").delete().in("id", oldIds);
  return true;
}

export type ParsedItem = {
  exerciseId: string;
  sets: number;
  reps: string;
  restSeconds: number;
  superset: string | null;
  note: string | null;
  alternative: string | null;
};
