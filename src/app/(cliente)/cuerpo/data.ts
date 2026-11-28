import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SKINFOLD_SITES, type BodyEntry, type CheckinFreq, type SkinfoldSite } from "@/lib/logic/body";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

const num = (v: number | string | null | undefined) => (v == null ? null : Number(v) > 0 ? Number(v) : null);

/** Lee `skinfolds` (jsonb): los 8 pliegues y la suma guardada (`sum`). */
function readFolds(raw: unknown): { folds: Partial<Record<SkinfoldSite, number>>; sum: number | null } {
  const folds: Partial<Record<SkinfoldSite, number>> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { folds, sum: null };
  const o = raw as Record<string, unknown>;
  for (const k of SKINFOLD_SITES) {
    const v = Number(o[k]);
    if (Number.isFinite(v) && v > 0) folds[k] = v;
  }
  const s = Number(o.sum);
  return { folds, sum: Number.isFinite(s) && s > 0 ? s : null };
}

/** Registros de peso y medidas del usuario (hasta los 1000 más recientes), en orden de fecha. */
export async function getBodyEntries(supabase: DB, userId: string): Promise<BodyEntry[]> {
  const { data } = await supabase
    .from("body_measurements")
    .select("id, measured_on, weight_kg, body_fat_pct, waist_cm, chest_cm, hip_cm, arm_cm, thigh_cm, skinfolds, notes, created_by")
    .eq("user_id", userId)
    .order("measured_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  return (data ?? [])
    .map((r) => {
      const { folds, sum } = readFolds(r.skinfolds);
      return {
        id: r.id,
        date: r.measured_on,
        weight: num(r.weight_kg),
        fat: num(r.body_fat_pct),
        waist: num(r.waist_cm),
        chest: num(r.chest_cm),
        hip: num(r.hip_cm),
        arm: num(r.arm_cm),
        thigh: num(r.thigh_cm),
        skinfolds: folds,
        sum,
        notes: r.notes,
        byPro: r.created_by !== userId,
        createdBy: r.created_by,
      };
    })
    .reverse();
}

export type CheckinSettings = { weight: CheckinFreq; measures: CheckinFreq };

export async function getCheckinSettings(supabase: DB, userId: string): Promise<CheckinSettings> {
  const { data } = await supabase
    .from("user_settings")
    .select("checkin_weight, checkin_measures")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    weight: (data?.checkin_weight as CheckinFreq) ?? "weekly",
    measures: (data?.checkin_measures as CheckinFreq) ?? "monthly",
  };
}
