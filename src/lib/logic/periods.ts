/**
 * Periodos para gráficos e informes (`periods` de v1): las últimas N semanas o meses.
 * La semana empieza en lunes. Días como "yyyy-MM-dd" en hora de Madrid.
 */
import { addDays, formatKeyMonth, formatKeyShort, isoToMadrid, startOfMonthKey, startOfWeekKey } from "./dates";

export type SeriesKind = "week" | "month";

export type Period = {
  /** Primer día (incluido). */
  from: string;
  /** Día siguiente al último (excluido). */
  to: string;
  /** Etiqueta corta para el eje: "24/11" o "nov". */
  label: string;
  /** Etiqueta larga: "Semana del 24 nov" o "noviembre de 2026". */
  title: string;
};

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Las `n` últimas semanas o meses, de la más antigua a la actual. */
export function lastPeriods(kind: SeriesKind, n: number, today: string): Period[] {
  const out: Period[] = [];
  if (kind === "week") {
    const ws = startOfWeekKey(today);
    for (let i = n - 1; i >= 0; i--) {
      const from = addDays(ws, -7 * i);
      out.push({
        from,
        to: addDays(from, 7),
        label: `${Number(from.slice(8))}/${Number(from.slice(5, 7))}`,
        title: `Semana del ${formatKeyShort(from)}`,
      });
    }
  } else {
    for (let i = n - 1; i >= 0; i--) {
      const from = startOfMonthKey(today, -i);
      out.push({
        from,
        to: startOfMonthKey(from, 1),
        label: MONTHS[Number(from.slice(5, 7)) - 1]!,
        title: formatKeyMonth(from),
      });
    }
  }
  return out;
}

/** Índice del periodo que contiene el día, o -1. */
export function periodIndex(periods: readonly Period[], day: string): number {
  return periods.findIndex((p) => day >= p.from && day < p.to);
}

/** Día de Madrid de un instante. */
export function dayOf(iso: string): string {
  return isoToMadrid(iso).date;
}

/** Media de una lista (null si está vacía). */
export function average(values: readonly number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Vistas de los informes (`?vista=`): semanal (por defecto) o mensual. */
export function parseReportView(value: unknown): { vista: "semanal" | "mensual"; kind: SeriesKind } {
  return value === "mensual" ? { vista: "mensual", kind: "month" } : { vista: "semanal", kind: "week" };
}
