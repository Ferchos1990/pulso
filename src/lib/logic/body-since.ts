/**
 * Fecha de corte de Cuerpo (tanda 5): «Desde» elige el primer día de los gráficos, la tabla, las
 * variaciones y el Excel. Funciones puras; días "yyyy-MM-dd" en hora de Madrid.
 */
import { measureTrend, type BodyEntry, type MeasureKey } from "./body";
import { addDays, isDayKey, startOfMonthKey, startOfWeekKey } from "./dates";
import { lastPeriods, type Period, type SeriesKind } from "./periods";

/** Accesos rápidos. `date` = fecha elegida a mano. */
export const SINCE_PRESETS = ["pro", "month", "3months", "all"] as const;
export type SincePreset = (typeof SINCE_PRESETS)[number];
export type SinceChoice = { kind: SincePreset } | { kind: "date"; date: string };

export const SINCE_LABEL: Record<SincePreset, string> = {
  pro: "Última medición del entrenador",
  month: "Último mes",
  "3months": "Últimos 3 meses",
  all: "Todo",
};

export const DEFAULT_SINCE: SinceChoice = { kind: "all" };

/** Mismo día `months` meses antes (si el mes no tiene ese día, el último del mes). */
export function monthsBefore(today: string, months: number): string {
  const first = startOfMonthKey(today, -months);
  const lastDay = Number(addDays(startOfMonthKey(first, 1), -1).slice(8));
  const day = Math.min(Number(today.slice(8)), lastDay);
  return `${first.slice(0, 8)}${String(day).padStart(2, "0")}`;
}

/** Fecha de la última medición registrada por un profesional, o null. */
export function lastProDate(entries: readonly BodyEntry[]): string | null {
  let last: string | null = null;
  for (const e of entries) if (e.byPro && (!last || e.date > last)) last = e.date;
  return last;
}

/** Primer día incluido según la elección, o null para «Todo» (o si no hay medición del entrenador). */
export function sinceDate(choice: SinceChoice, entries: readonly BodyEntry[], today: string): string | null {
  switch (choice.kind) {
    case "pro":
      return lastProDate(entries);
    case "month":
      return monthsBefore(today, 1);
    case "3months":
      return monthsBefore(today, 3);
    case "date":
      return isDayKey(choice.date) && choice.date <= today ? choice.date : null;
    default:
      return null;
  }
}

/** Registros desde `from` (incluido). Sin fecha, todos. */
export function entriesSince(entries: readonly BodyEntry[], from: string | null): BodyEntry[] {
  return from ? entries.filter((e) => e.date >= from) : [...entries];
}

/**
 * Periodos (semanas o meses) para los gráficos: desde el que contiene `from` hasta el actual.
 * Sin fecha, los 12 últimos (como antes). Máximo `max` periodos.
 */
export function periodsSince(kind: SeriesKind, from: string | null, today: string, max = kind === "week" ? 104 : 60): Period[] {
  if (!from) return lastPeriods(kind, 12, today);
  let n: number;
  if (kind === "week") {
    n = Math.round((Date.parse(startOfWeekKey(today)) - Date.parse(startOfWeekKey(from))) / (7 * 86_400_000)) + 1;
  } else {
    n = (Number(today.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
  }
  return lastPeriods(kind, Math.max(1, Math.min(max, n)), today);
}

/** Variación de las medidas principales entre el primer y el último registro del rango. */
export function changesSince(
  entries: readonly BodyEntry[],
  keys: readonly MeasureKey[] = ["weight", "fat", "waist", "sum"],
): { key: MeasureKey; first: { date: string; value: number }; last: { date: string; value: number }; change: number }[] {
  return keys
    .map((key) => ({ key, t: measureTrend(entries, key) }))
    .filter((x) => x.t && x.t.count > 1)
    .map(({ key, t }) => ({ key, first: t!.first, last: t!.last, change: t!.change }));
}

/** Lee la elección guardada (texto) de forma segura. */
export function parseSinceChoice(raw: unknown): SinceChoice {
  if (typeof raw !== "string") return DEFAULT_SINCE;
  if ((SINCE_PRESETS as readonly string[]).includes(raw)) return { kind: raw as SincePreset };
  if (raw.startsWith("date:") && isDayKey(raw.slice(5))) return { kind: "date", date: raw.slice(5) };
  return DEFAULT_SINCE;
}

export function serializeSinceChoice(c: SinceChoice): string {
  return c.kind === "date" ? `date:${c.date}` : c.kind;
}
