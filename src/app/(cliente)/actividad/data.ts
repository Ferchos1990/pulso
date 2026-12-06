import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseTrack, type TrackPoint } from "@/lib/logic/activity";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

export type ActivityView = {
  id: string;
  sport: string;
  startedAt: string;
  durationSeconds: number;
  distanceM: number;
  notes: string;
  track: TrackPoint[];
  /** Origen: gps, manual, file (GPX/TCX importado) o v1. */
  source: string;
  /** Desnivel positivo (m), solo en actividades importadas con altitud. */
  elevationGainM: number | null;
};

/** Miniatura del recorrido: como mucho ~120 puntos (conserva los saltos de tramo). */
function thin(track: TrackPoint[], max = 120): TrackPoint[] {
  if (track.length <= max) return track;
  const step = Math.ceil(track.length / max);
  return track.filter(
    (p, i) => i % step === 0 || p[3] || i === track.length - 1,
  );
}

/** Historial: las `limit` actividades más recientes (y el total). */
export async function getActivities(
  supabase: DB,
  userId: string,
  limit: number,
): Promise<{ items: ActivityView[]; total: number }> {
  const { data, count } = await supabase
    .from("activities")
    .select(
      "id, sport, started_at, duration_seconds, distance_m, notes, track, source, elevation_gain_m",
      { count: "exact" },
    )
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .limit(limit);
  const items = (data ?? []).map((a) => ({
    id: a.id,
    sport: a.sport,
    startedAt: a.started_at,
    durationSeconds: a.duration_seconds,
    distanceM: a.distance_m,
    notes: a.notes ?? "",
    track: thin(parseTrack(a.track)),
    source: a.source,
    elevationGainM: a.elevation_gain_m,
  }));
  return { items, total: count ?? items.length };
}

export async function getActivity(
  supabase: DB,
  userId: string,
  id: string,
): Promise<ActivityView | null> {
  const { data: a } = await supabase
    .from("activities")
    .select("id, sport, started_at, duration_seconds, distance_m, notes, track, source, elevation_gain_m")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!a) return null;
  return {
    id: a.id,
    sport: a.sport,
    startedAt: a.started_at,
    durationSeconds: a.duration_seconds,
    distanceM: a.distance_m,
    notes: a.notes ?? "",
    track: parseTrack(a.track),
    source: a.source,
    elevationGainM: a.elevation_gain_m,
  };
}

/** Último peso registrado (para las kcal estimadas); null si no hay. */
export async function getLatestWeight(
  supabase: DB,
  userId: string,
): Promise<number | null> {
  const { data } = await supabase
    .from("body_measurements")
    .select("weight_kg")
    .eq("user_id", userId)
    .not("weight_kg", "is", null)
    .order("measured_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.weight_kg ? Number(data.weight_kg) : null;
}
