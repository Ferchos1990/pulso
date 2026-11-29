/**
 * Cálculos de los informes de cada sección (Entrenar, Actividad) y del consolidado.
 * Funciones puras: reciben datos ya leídos y devuelven series por periodo.
 */
import { activityKcal, sportOf, workoutKcal } from "./activity";
import { dayOf, type Period } from "./periods";
import type { ActivityLite, WorkoutLite } from "./reports";

const inPeriod = (p: Period, iso: string) => {
  const d = dayOf(iso);
  return d >= p.from && d < p.to;
};

// ─────────────────────────────────────────────
// Entrenar: frecuencia por grupo muscular
// ─────────────────────────────────────────────

/** Sesión de gimnasio con los grupos musculares que trabajó. */
export type WorkoutGroups = { startedAt: string; groups: readonly string[] };

/**
 * Número de sesiones que trabajaron cada grupo en cada periodo (una sesión cuenta una vez por
 * grupo aunque haga varios ejercicios de él).
 */
export function muscleGroupFrequency(periods: readonly Period[], sessions: readonly WorkoutGroups[], groups: readonly string[]): Record<string, number[]> {
  const out: Record<string, number[]> = Object.fromEntries(groups.map((g) => [g, periods.map(() => 0)]));
  for (const s of sessions) {
    const i = periods.findIndex((p) => inPeriod(p, s.startedAt));
    if (i < 0) continue;
    for (const g of new Set(s.groups)) if (out[g]) out[g]![i]!++;
  }
  return out;
}

// ─────────────────────────────────────────────
// Actividad: por deporte
// ─────────────────────────────────────────────

export type SportTotals = { sport: string; name: string; sessions: number; hours: number; km: number; kcal: number };

/** Sesiones, horas, km y kcal estimadas por deporte, de más a menos sesiones. */
export function sportTotals(activities: readonly ActivityLite[], weightKg: number | null): SportTotals[] {
  const m = new Map<string, SportTotals>();
  for (const a of activities) {
    const id = sportOf(a.sport).id;
    const o = m.get(id) ?? { sport: id, name: sportOf(id).name, sessions: 0, hours: 0, km: 0, kcal: 0 };
    o.sessions++;
    o.hours += a.durationSeconds / 3600;
    o.km += (a.distanceM || 0) / 1000;
    o.kcal += activityKcal(id, a.durationSeconds, weightKg);
    m.set(id, o);
  }
  return [...m.values()].sort((a, b) => b.sessions - a.sessions || b.hours - a.hours);
}

export type SportMetric = "sessions" | "hours" | "km" | "kcal";

/**
 * Una serie por deporte (los `top` con más sesiones y el resto en «Otros») con la métrica de
 * cada periodo, para barras apiladas.
 */
export function sportSeries(
  periods: readonly Period[],
  activities: readonly ActivityLite[],
  metric: SportMetric,
  weightKg: number | null,
  top = 4,
): { sport: string; name: string; values: number[] }[] {
  const order = sportTotals(activities, weightKg).map((s) => s.sport);
  const main = order.slice(0, top);
  const hasRest = order.length > top;
  const series = [...main.map((s) => ({ sport: s, name: sportOf(s).name })), ...(hasRest ? [{ sport: "_rest", name: "Otros" }] : [])].map((s) => ({
    ...s,
    values: periods.map(() => 0),
  }));
  for (const a of activities) {
    const i = periods.findIndex((p) => inPeriod(p, a.startedAt));
    if (i < 0) continue;
    const id = sportOf(a.sport).id;
    const s = series.find((x) => x.sport === id) ?? series.find((x) => x.sport === "_rest");
    if (!s) continue;
    s.values[i]! +=
      metric === "sessions"
        ? 1
        : metric === "hours"
          ? a.durationSeconds / 3600
          : metric === "km"
            ? (a.distanceM || 0) / 1000
            : activityKcal(id, a.durationSeconds, weightKg);
  }
  return series;
}

// ─────────────────────────────────────────────
// Kcal quemadas con ejercicio (MET)
// ─────────────────────────────────────────────

export type BurnRow = { gym: number; activity: number; total: number };

/** Kcal estimadas (MET × peso × horas) de gimnasio y actividades en cada periodo. */
export function exerciseKcalByPeriod(
  periods: readonly Period[],
  workouts: readonly WorkoutLite[],
  activities: readonly ActivityLite[],
  weightKg: number | null,
): BurnRow[] {
  return periods.map((p) => {
    const gym = workouts.filter((w) => inPeriod(p, w.startedAt)).reduce((s, w) => s + workoutKcal(w.durationSeconds, weightKg), 0);
    const activity = activities
      .filter((a) => inPeriod(p, a.startedAt))
      .reduce((s, a) => s + activityKcal(a.sport, a.durationSeconds, weightKg), 0);
    return { gym, activity, total: gym + activity };
  });
}
