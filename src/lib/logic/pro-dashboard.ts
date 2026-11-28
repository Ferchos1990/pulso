/**
 * Seguimiento del panel profesional (docs/01 · Seguimiento): semáforo por cliente y alertas.
 * Solo se calcula con los bloques que el cliente comparte; lo que no comparte queda en null.
 */
import { addDays } from "./dates";

export type Shares = { training: boolean; nutrition: boolean; body: boolean; activity: boolean };

export type Light = "green" | "amber" | "red" | "none";

export type AlertKind = "inactive" | "adherence" | "weight_drop";

export type Alert = { kind: AlertKind; text: string };

export type WeightPoint = { date: string; weight: number };

export type ClientSignals = {
  today: string;
  shares: Shares;
  /** Objetivo de cumplimiento del cliente (80 % por defecto). */
  adherenceTarget: number;
  /** % de comidas cumplidas: semana actual, pasada y la anterior (null = sin datos o no compartido). */
  adherence: { current: number | null; last: number | null; before: number | null } | null;
  /** Entrenos de gimnasio: esta semana y la pasada (null = no compartido). */
  workouts: { current: number; last: number } | null;
  /** Último día con algún registro en los bloques compartidos (null = ninguno). */
  lastRecord: string | null;
  /** Registros de peso (null = no compartido). */
  weights: WeightPoint[] | null;
};

export type WeightTrend = {
  last: WeightPoint;
  /** Cambio semanal estimado en kg (negativo = baja). */
  weeklyKg: number;
  /** Cambio semanal en % del peso de referencia. */
  weeklyPct: number;
};

export type ClientStatus = {
  light: Light;
  alerts: Alert[];
  /** Días desde el último registro (null si no hay ninguno o no comparte nada que lo permita). */
  daysSinceRecord: number | null;
  weightTrend: WeightTrend | null;
};

/** Días que hay que pasar sin registrar para avisar (docs/01). */
export const INACTIVE_DAYS = 4;
/** Bajada de peso semanal (en %) a partir de la cual se avisa (docs/01). */
export const WEIGHT_DROP_PCT = 1;

const MS_DAY = 86_400_000;

/** Redondeo simétrico (−1,25 → −1,3, igual que 1,25 → 1,3). */
const round = (v: number, dec: number) => (Math.sign(v) * Math.round(Math.abs(v) * 10 ** dec)) / 10 ** dec;

/** Días enteros entre dos días "yyyy-MM-dd" (b − a). */
export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_DAY);
}

/**
 * Tendencia semanal del peso: compara el último registro (de los últimos 14 días) con el
 * último registro de entre 7 y 21 días antes, y lo lleva a una semana.
 */
export function weightTrend(points: readonly WeightPoint[], today: string): WeightTrend | null {
  const ws = points.filter((p) => p.weight > 0 && p.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const last = ws[ws.length - 1];
  if (!last || dayDiff(last.date, today) > 14) return null;
  const ref = [...ws]
    .reverse()
    .find((p) => p.date <= addDays(last.date, -7) && p.date >= addDays(last.date, -21));
  if (!ref) return null;
  const days = dayDiff(ref.date, last.date);
  const weeklyKg = ((last.weight - ref.weight) / days) * 7;
  return {
    last,
    weeklyKg: round(weeklyKg, 2),
    weeklyPct: round((weeklyKg / ref.weight) * 100, 1),
  };
}

const anyShared = (s: Shares) => s.training || s.nutrition || s.body || s.activity;

/** Semáforo y alertas de un cliente. */
export function clientStatus(input: ClientSignals): ClientStatus {
  const { today, shares, adherence, adherenceTarget } = input;
  const alerts: Alert[] = [];

  const daysSinceRecord = input.lastRecord ? dayDiff(input.lastRecord, today) : null;
  if (anyShared(shares) && (daysSinceRecord == null || daysSinceRecord >= INACTIVE_DAYS)) {
    alerts.push({
      kind: "inactive",
      text: daysSinceRecord == null ? "Sin registros todavía" : `${daysSinceRecord} días sin registrar`,
    });
  }

  if (
    adherence &&
    adherence.last != null &&
    adherence.before != null &&
    adherence.last < adherenceTarget &&
    adherence.before < adherenceTarget
  ) {
    alerts.push({ kind: "adherence", text: `Cumplimiento por debajo del ${adherenceTarget} % dos semanas seguidas` });
  }

  const trend = input.weights ? weightTrend(input.weights, today) : null;
  if (trend && trend.weeklyPct < -WEIGHT_DROP_PCT) {
    alerts.push({ kind: "weight_drop", text: `Baja de peso de ${Math.abs(trend.weeklyPct).toLocaleString("es-ES")} % a la semana` });
  }

  let light: Light;
  if (!anyShared(shares)) light = "none";
  else if (alerts.length) light = "red";
  else if (
    (adherence?.current != null && adherence.current < adherenceTarget) ||
    (daysSinceRecord != null && daysSinceRecord >= 2)
  )
    light = "amber";
  else light = "green";

  return { light, alerts, daysSinceRecord, weightTrend: trend };
}

export const LIGHT_LABEL: Record<Light, string> = {
  green: "Al día",
  amber: "Atención",
  red: "Revisar",
  none: "No comparte datos",
};

/** Orden de la lista: primero lo que hay que revisar. */
export const LIGHT_ORDER: Record<Light, number> = { red: 0, amber: 1, green: 2, none: 3 };
