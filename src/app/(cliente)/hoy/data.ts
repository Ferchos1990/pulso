import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { madridToIso } from "@/lib/logic/dates";
import type { ActivityLite, WorkoutLite } from "@/lib/logic/reports";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

const PAGE = 1000;

/** Instante de inicio del día (00:00 en Madrid). */
const dayStartIso = (day: string) => madridToIso(day, "00:00")!;

/** Entrenos de [from, to) en hora de Madrid, con su volumen. `limit` = solo los más recientes. */
export async function getWorkoutsLite(supabase: DB, userId: string, from: string | null, to: string | null, limit?: number): Promise<WorkoutLite[]> {
  const out: WorkoutLite[] = [];
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase
      .from("workouts")
      .select("id, name, started_at, duration_seconds, workout_sets(kg, reps)")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .order("id");
    if (from) q = q.gte("started_at", dayStartIso(from));
    if (to) q = q.lt("started_at", dayStartIso(to));
    const size = limit ? Math.min(limit, PAGE) : PAGE;
    const { data } = await q.range(offset, offset + size - 1);
    for (const w of data ?? []) {
      out.push({
        id: w.id,
        name: w.name,
        startedAt: w.started_at,
        durationSeconds: w.duration_seconds,
        volume: w.workout_sets.reduce((s, x) => s + Number(x.kg) * x.reps, 0),
      });
    }
    if (limit || !data || data.length < size) break;
  }
  return out;
}

/** Actividades de [from, to) en hora de Madrid (sin el recorrido). */
export async function getActivitiesLite(supabase: DB, userId: string, from: string | null, to: string | null, limit?: number): Promise<ActivityLite[]> {
  const out: ActivityLite[] = [];
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase
      .from("activities")
      .select("id, sport, started_at, duration_seconds, distance_m")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .order("id");
    if (from) q = q.gte("started_at", dayStartIso(from));
    if (to) q = q.lt("started_at", dayStartIso(to));
    const size = limit ? Math.min(limit, PAGE) : PAGE;
    const { data } = await q.range(offset, offset + size - 1);
    for (const a of data ?? []) {
      out.push({ id: a.id, sport: a.sport, startedAt: a.started_at, durationSeconds: a.duration_seconds, distanceM: a.distance_m });
    }
    if (limit || !data || data.length < size) break;
  }
  return out;
}
