/**
 * Resúmenes de actividad para Hoy, Calendario e Informes (portado de legacy/pulso-v1.html:
 * renderHoy, activeDays, calendarHtml, periodStats y renderReports).
 */
import { daysBetween, startOfMonthKey, weekdayIndex } from "./dates";
import { dayOf, type Period } from "./periods";

export type WorkoutLite = { id: string; name: string; startedAt: string; durationSeconds: number; volume: number };
export type ActivityLite = { id: string; sport: string; startedAt: string; durationSeconds: number; distanceM: number };

// ─────────────────────────────────────────────
// Semana (Hoy)
// ─────────────────────────────────────────────

export type WeekTotals = { workouts: number; km: number; minutes: number };

/** Entrenos, km y minutos (gimnasio + actividades) desde `from` (incluido) hasta `to` (excluido). */
export function rangeTotals(workouts: readonly WorkoutLite[], activities: readonly ActivityLite[], from: string, to: string): WeekTotals {
  const inRange = (iso: string) => {
    const d = dayOf(iso);
    return d >= from && d < to;
  };
  const ws = workouts.filter((w) => inRange(w.startedAt));
  const as = activities.filter((a) => inRange(a.startedAt));
  return {
    workouts: ws.length,
    km: as.reduce((s, a) => s + (a.distanceM || 0), 0) / 1000,
    minutes: (ws.reduce((s, w) => s + w.durationSeconds, 0) + as.reduce((s, a) => s + a.durationSeconds, 0)) / 60,
  };
}

// ─────────────────────────────────────────────
// Calendario
// ─────────────────────────────────────────────

export type DayActivity = { workouts: WorkoutLite[]; activities: ActivityLite[] };

/** Lo hecho cada día (clave "yyyy-MM-dd" en hora de Madrid). */
export function activeDays(workouts: readonly WorkoutLite[], activities: readonly ActivityLite[]): Record<string, DayActivity> {
  const out: Record<string, DayActivity> = {};
  const at = (iso: string) => (out[dayOf(iso)] ??= { workouts: [], activities: [] });
  for (const w of workouts) at(w.startedAt).workouts.push(w);
  for (const a of activities) at(a.startedAt).activities.push(a);
  for (const d of Object.values(out)) {
    d.workouts.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    d.activities.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }
  return out;
}

export type MonthGrid = {
  /** Primer día del mes. */
  month: string;
  /** Huecos antes del día 1 (la semana empieza en lunes). */
  leading: number;
  days: string[];
};

/** Rejilla de un mes ("yyyy-MM-01" o cualquier día del mes). */
export function monthGrid(anyDay: string): MonthGrid {
  const month = startOfMonthKey(anyDay);
  return { month, leading: weekdayIndex(month), days: daysBetween(month, startOfMonthKey(month, 1)) };
}

export type MonthCounts = { activeDays: number; gym: number; other: number };

export function monthCounts(grid: MonthGrid, days: Record<string, DayActivity>): MonthCounts {
  let activeDaysN = 0, gym = 0, other = 0;
  for (const k of grid.days) {
    const e = days[k];
    if (!e || (!e.workouts.length && !e.activities.length)) continue;
    activeDaysN++;
    gym += e.workouts.length;
    other += e.activities.length;
  }
  return { activeDays: activeDaysN, gym, other };
}

/** "2026-11" → mes válido (primer día) o null. */
export function parseMonthParam(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return `${value}-01`;
}

// ─────────────────────────────────────────────
// Informes por periodo
// ─────────────────────────────────────────────

export type SportBreakdown = { sport: string; sessions: number; minutes: number; km: number };

export type PeriodActivityStats = {
  gym: number;
  other: number;
  /** Días distintos con gimnasio u otra actividad. */
  activeDays: number;
  gymMinutes: number;
  otherMinutes: number;
  km: number;
  volume: number;
  sports: SportBreakdown[];
};

/** Sesiones, horas, km, volumen y desglose por deporte de cada periodo (periodStats de v1). */
export function periodActivityStats(
  periods: readonly Period[],
  workouts: readonly WorkoutLite[],
  activities: readonly ActivityLite[],
): PeriodActivityStats[] {
  return periods.map((p) => {
    const inP = (iso: string) => {
      const d = dayOf(iso);
      return d >= p.from && d < p.to;
    };
    const ws = workouts.filter((w) => inP(w.startedAt));
    const as = activities.filter((a) => inP(a.startedAt));
    const days = new Set([...ws.map((w) => dayOf(w.startedAt)), ...as.map((a) => dayOf(a.startedAt))]);
    return {
      gym: ws.length,
      other: as.length,
      activeDays: days.size,
      gymMinutes: ws.reduce((s, w) => s + w.durationSeconds, 0) / 60,
      otherMinutes: as.reduce((s, a) => s + a.durationSeconds, 0) / 60,
      km: as.reduce((s, a) => s + (a.distanceM || 0), 0) / 1000,
      volume: ws.reduce((s, w) => s + w.volume, 0),
      sports: sportBreakdown(as),
    };
  });
}

/** Sesiones, minutos y km por deporte, de más a menos sesiones. */
export function sportBreakdown(activities: readonly ActivityLite[]): SportBreakdown[] {
  const m = new Map<string, SportBreakdown>();
  for (const a of activities) {
    const o = m.get(a.sport) ?? { sport: a.sport, sessions: 0, minutes: 0, km: 0 };
    o.sessions++;
    o.minutes += a.durationSeconds / 60;
    o.km += (a.distanceM || 0) / 1000;
    m.set(a.sport, o);
  }
  return [...m.values()].sort((a, b) => b.sessions - a.sessions || b.minutes - a.minutes);
}

/** Diferencia frente al periodo anterior como texto ("+2", "−1,5", "Igual"). */
export function deltaLabel(current: number, previous: number, decimals = 0): { text: string; sign: -1 | 0 | 1 } {
  const f = 10 ** decimals;
  const d = Math.round((current - previous) * f) / f;
  if (!d) return { text: "Igual", sign: 0 };
  const abs = Math.abs(d).toLocaleString("es-ES", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return { text: `${d > 0 ? "+" : "−"}${abs}`, sign: d > 0 ? 1 : -1 };
}
