import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { strengthSeries, type LoggedSet } from "@/lib/logic/training";
import { formatDayShort } from "@/lib/logic/dates";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

export type StrengthExercise = {
  key: string;
  name: string;
  sessions: number;
  bodyweight: boolean;
  labels: string[];
  /** 1RM estimado (o repeticiones máximas si es con peso corporal). */
  values: number[];
  /** Peso máximo de cada sesión (null con peso corporal). */
  topKg: (number | null)[];
};

const PAGE = 1000;
const MAX_ROWS = 20000;

/**
 * Progreso por ejercicio: ejercicios ordenados por número de sesiones, con la serie de sus
 * últimas 20 sesiones (1RM estimado de Epley y peso máximo). Como mucho 40 ejercicios.
 */
export async function getStrength(supabase: DB, userId: string): Promise<StrengthExercise[]> {
  type Row = { workout_id: string; exercise_id: string | null; exercise_name: string; kg: number; reps: number; workouts: { started_at: string } | null };
  const rows: Row[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data } = await supabase
      .from("workout_sets")
      .select("workout_id, exercise_id, exercise_name, kg, reps, workouts!inner(started_at, user_id)")
      .eq("workouts.user_id", userId)
      .order("id")
      .range(offset, offset + PAGE - 1);
    rows.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) break;
  }

  const byEx = new Map<string, { name: string; sessions: Map<string, { at: string; sets: LoggedSet[] }> }>();
  for (const r of rows) {
    if (!r.workouts) continue;
    const key = r.exercise_id ?? `n:${r.exercise_name}`;
    const ex = byEx.get(key) ?? { name: r.exercise_name, sessions: new Map() };
    const s = ex.sessions.get(r.workout_id) ?? { at: r.workouts.started_at, sets: [] };
    s.sets.push({ kg: Number(r.kg), reps: r.reps });
    ex.sessions.set(r.workout_id, s);
    byEx.set(key, ex);
  }

  return [...byEx.entries()]
    .map(([key, ex]) => {
      const sessions = [...ex.sessions.values()].sort((a, b) => a.at.localeCompare(b.at)).slice(-20);
      const series = strengthSeries(sessions.map((s) => s.sets));
      const kept = sessions.filter((s) => s.sets.length);
      return {
        key,
        name: ex.name,
        sessions: ex.sessions.size,
        bodyweight: series.bodyweight,
        labels: kept.map((s) => formatDayShort(s.at)),
        values: series.values,
        topKg: series.topKg,
      };
    })
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, "es"))
    .slice(0, 40);
}
