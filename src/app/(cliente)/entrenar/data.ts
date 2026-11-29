import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getBaseExercises } from "@/lib/catalog";
import type { Database } from "@/lib/supabase/types";
import { lastSetsByExercise, type LoggedSet } from "@/lib/logic/training";
import type { MuscleGroup } from "@/lib/validation/training";

type DB = SupabaseClient<Database>;

export type CatalogExercise = { id: string; name: string; muscleGroup: MuscleGroup; custom: boolean };

export type RoutineItemView = {
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  superset: string | null;
  note: string | null;
  alternative: string | null;
};

export type RoutineView = {
  id: string;
  name: string;
  /** true si la ha creado el propio usuario (puede editar su estructura). */
  editable: boolean;
  /** Nombre del profesional que la asignó (si no es propia). */
  assignedBy: string | null;
  items: RoutineItemView[];
};

/** Ejercicios para el selector: base y propios. */
export async function getExerciseCatalog(supabase: DB, userId: string): Promise<CatalogExercise[]> {
  // Base: caché compartida del servidor (lib/catalog). Propios: con la sesión del usuario.
  const [base, { data: own }] = await Promise.all([
    getBaseExercises(supabase),
    supabase.from("exercises").select("id, name, muscle_group").eq("owner_id", userId).order("name"),
  ]);
  return [
    ...base.map((e) => ({ id: e.id, name: e.name, muscleGroup: e.muscle_group as MuscleGroup, custom: false })),
    ...(own ?? []).map((e) => ({ id: e.id, name: e.name, muscleGroup: e.muscle_group as MuscleGroup, custom: true })),
  ].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

const ROUTINE_SELECT =
  "id, name, owner_id, updated_at, routine_items(position, exercise_id, sets, reps, rest_seconds, superset, note, alternative, exercises(name))";

type RoutineRow = {
  id: string;
  name: string;
  owner_id: string;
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

function toRoutineView(r: RoutineRow, userId: string, names: Map<string, string>): RoutineView {
  return {
    id: r.id,
    name: r.name,
    editable: r.owner_id === userId,
    assignedBy: r.owner_id === userId ? null : (names.get(r.owner_id) ?? "tu profesional"),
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

async function ownerNames(supabase: DB, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  // RLS (profiles_select): solo se ven los perfiles con vínculo activo.
  const { data } = await supabase.from("profiles").select("id, display_name").in("id", ids);
  return new Map((data ?? []).map((p) => [p.id, p.display_name]));
}

/** Rutinas del usuario: propias y asignadas por sus profesionales. */
export async function getRoutines(supabase: DB, userId: string): Promise<RoutineView[]> {
  const { data } = await supabase
    .from("routines")
    .select(ROUTINE_SELECT)
    .eq("client_id", userId)
    .eq("archived", false)
    .order("created_at");
  const rows = (data ?? []) as unknown as RoutineRow[];
  const others = [...new Set(rows.map((r) => r.owner_id).filter((id) => id !== userId))];
  const names = await ownerNames(supabase, others);
  return rows.map((r) => toRoutineView(r, userId, names));
}

export async function getRoutine(supabase: DB, userId: string, id: string): Promise<RoutineView | null> {
  const { data } = await supabase
    .from("routines")
    .select(ROUTINE_SELECT)
    .eq("id", id)
    .eq("client_id", userId)
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as RoutineRow;
  const names = await ownerNames(supabase, row.owner_id === userId ? [] : [row.owner_id]);
  return toRoutineView(row, userId, names);
}

/** Series de la última sesión de cada ejercicio (entre los últimos 120 entrenos). */
export async function getLastSets(
  supabase: DB,
  userId: string,
  exerciseIds: string[],
  excludeWorkoutId?: string,
): Promise<Record<string, LoggedSet[]>> {
  if (!exerciseIds.length) return {};
  let q = supabase
    .from("workouts")
    .select("id")
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .limit(120);
  if (excludeWorkoutId) q = q.neq("id", excludeWorkoutId);
  const { data: ws } = await q;
  const order = (ws ?? []).map((w) => w.id);
  if (!order.length) return {};
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("workout_id, exercise_id, set_index, kg, reps, rpe")
    .in("workout_id", order)
    .in("exercise_id", exerciseIds)
    .order("set_index");
  const byWorkout = new Map<string, { exerciseId: string | null; kg: number; reps: number; rpe: number | null }[]>();
  for (const s of sets ?? []) {
    const list = byWorkout.get(s.workout_id) ?? [];
    list.push({ exerciseId: s.exercise_id, kg: Number(s.kg), reps: s.reps, rpe: s.rpe == null ? null : Number(s.rpe) });
    byWorkout.set(s.workout_id, list);
  }
  const map = lastSetsByExercise(order.map((id) => ({ sets: byWorkout.get(id) ?? [] })));
  const out: Record<string, LoggedSet[]> = {};
  for (const [id, list] of map) out[id] = list.map(({ kg, reps, rpe }) => ({ kg, reps, rpe }));
  return out;
}

export type WorkoutSummary = {
  id: string;
  name: string;
  startedAt: string;
  durationSeconds: number;
  exerciseCount: number;
  volume: number;
};

/** Historial: los `limit` entrenos más recientes (y si hay más). */
export async function getHistory(
  supabase: DB,
  userId: string,
  limit: number,
): Promise<{ items: WorkoutSummary[]; total: number }> {
  const { data, count } = await supabase
    .from("workouts")
    .select("id, name, started_at, duration_seconds, workout_sets(kg, reps, ex_position)", { count: "exact" })
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .limit(limit);
  const items = (data ?? []).map((w) => ({
    id: w.id,
    name: w.name,
    startedAt: w.started_at,
    durationSeconds: w.duration_seconds,
    exerciseCount: new Set(w.workout_sets.map((s) => s.ex_position)).size,
    volume: w.workout_sets.reduce((sum, s) => sum + Number(s.kg) * s.reps, 0),
  }));
  return { items, total: count ?? items.length };
}

export type WorkoutDetail = {
  id: string;
  name: string;
  routineId: string | null;
  startedAt: string;
  durationSeconds: number;
  exercises: {
    exerciseId: string | null;
    name: string;
    target: string;
    restSeconds: number;
    sets: LoggedSet[];
  }[];
};

export async function getWorkout(
  supabase: DB,
  userId: string,
  id: string,
  defaultRest: number,
): Promise<WorkoutDetail | null> {
  const { data: w } = await supabase
    .from("workouts")
    .select("id, name, routine_id, started_at, duration_seconds, workout_sets(exercise_id, exercise_name, ex_position, set_index, kg, reps, rpe)")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!w) return null;

  // Objetivo y descanso de la rutina de origen, para poder editar el entreno con ellos.
  const fromRoutine = new Map<string, { reps: string; rest: number }>();
  if (w.routine_id) {
    const { data: items } = await supabase
      .from("routine_items")
      .select("exercise_id, reps, rest_seconds")
      .eq("routine_id", w.routine_id);
    for (const it of items ?? []) fromRoutine.set(it.exercise_id, { reps: it.reps, rest: it.rest_seconds });
  }

  const groups = new Map<number, WorkoutDetail["exercises"][number]>();
  const sorted = [...w.workout_sets].sort((a, b) => a.ex_position - b.ex_position || a.set_index - b.set_index);
  for (const s of sorted) {
    let g = groups.get(s.ex_position);
    if (!g) {
      const r = s.exercise_id ? fromRoutine.get(s.exercise_id) : undefined;
      g = { exerciseId: s.exercise_id, name: s.exercise_name, target: r?.reps ?? "", restSeconds: r?.rest ?? defaultRest, sets: [] };
      groups.set(s.ex_position, g);
    }
    g.sets.push({ kg: Number(s.kg), reps: s.reps, rpe: s.rpe == null ? null : Number(s.rpe) });
  }

  return {
    id: w.id,
    name: w.name,
    routineId: w.routine_id,
    startedAt: w.started_at,
    durationSeconds: w.duration_seconds,
    exercises: [...groups.values()],
  };
}

export type TrainingSettings = { restDefault: number; bell: boolean };

export async function getTrainingSettings(supabase: DB, userId: string): Promise<TrainingSettings> {
  const { data } = await supabase
    .from("user_settings")
    .select("rest_default_seconds, bell")
    .eq("user_id", userId)
    .maybeSingle();
  return { restDefault: data?.rest_default_seconds ?? 90, bell: data?.bell ?? true };
}

/** Semanas marcadas como descarga (lunes "yyyy-MM-dd"), de la más reciente a la más antigua. */
export async function getDeloadWeeks(supabase: DB, userId: string): Promise<string[]> {
  const { data } = await supabase
    .from("deload_weeks")
    .select("week_start")
    .eq("user_id", userId)
    .order("week_start", { ascending: false })
    .limit(200);
  return (data ?? []).map((d) => d.week_start);
}
