/**
 * Histórico de Cuerpo en tabla (tipo hoja de cálculo): una fila por registro o por mes
 * (media del mes) y una columna por medida, con la diferencia frente a la fila anterior.
 */
import { startOfMonthKey } from "./dates";
import { measureValue, MEASURES, SKINFOLD_MEASURES, skinfoldSum, sortEntries, type BodyEntry, type MeasureInfo, type MeasureKey } from "./body";
import { mean, round } from "./stats";

export type BodyTableMode = "entry" | "month";

/** Columnas de la tabla, en orden: peso, % graso, perímetros, 8 pliegues y su sumatorio. */
export const BODY_TABLE_COLUMNS: readonly MeasureInfo[] = [
  ...MEASURES.filter((m) => m.key !== "sum"),
  ...SKINFOLD_MEASURES,
  MEASURES.find((m) => m.key === "sum")!,
];

/** Etiqueta corta para la cabecera de la tabla. */
export const BODY_TABLE_SHORT: Partial<Record<MeasureKey, string>> = { fat: "% graso", sum: "Σ pliegues" };

export type BodyTableRow = {
  /** Id del registro (modo registro) o primer día del mes (modo mes). */
  key: string;
  /** Primer día del periodo o fecha del registro ("yyyy-MM-dd"). */
  date: string;
  /** "28/11/26" o "nov 2026". */
  label: string;
  /** Registro original (solo en modo registro, para abrirlo y editarlo). */
  entry: BodyEntry | null;
  /** Número de registros que entran en la fila. */
  count: number;
  values: Partial<Record<MeasureKey, number>>;
  /** Diferencia con la fila anterior (más antigua) que tiene esa medida. */
  diffs: Partial<Record<MeasureKey, number>>;
};

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-11-28" → "28/11/26". */
export function dayLabel(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(2, 4)}`;
}

/** "2026-11-01" → "nov 2026". */
export function monthLabel(day: string): string {
  return `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
}

/** Valor de la columna en un registro: el sumatorio se calcula si no está guardado. */
export function tableValue(e: BodyEntry, key: MeasureKey): number | null {
  if (key === "sum") return measureValue(e, "sum") ?? skinfoldSum(e.skinfolds);
  return measureValue(e, key);
}

/**
 * Filas de la tabla, de la más reciente a la más antigua. Cada diferencia compara con la fila
 * anterior en el tiempo que tenga esa medida.
 */
export function bodyTableRows(entries: readonly BodyEntry[], mode: BodyTableMode): BodyTableRow[] {
  const sorted = sortEntries(entries);
  const keys = BODY_TABLE_COLUMNS.map((c) => c.key);
  let rows: Omit<BodyTableRow, "diffs">[];

  if (mode === "entry") {
    rows = sorted.map((e) => {
      const values: Partial<Record<MeasureKey, number>> = {};
      for (const k of keys) {
        const v = tableValue(e, k);
        if (v != null) values[k] = v;
      }
      return { key: e.id, date: e.date, label: dayLabel(e.date), entry: e, count: 1, values };
    });
  } else {
    const byMonth = new Map<string, BodyEntry[]>();
    for (const e of sorted) {
      const m = startOfMonthKey(e.date);
      byMonth.set(m, [...(byMonth.get(m) ?? []), e]);
    }
    rows = [...byMonth.entries()].map(([m, es]) => {
      const values: Partial<Record<MeasureKey, number>> = {};
      for (const k of keys) {
        const avg = mean(es.map((e) => tableValue(e, k)));
        if (avg != null) values[k] = round(avg, 1);
      }
      return { key: m, date: m, label: monthLabel(m), entry: null, count: es.length, values };
    });
  }

  const last: Partial<Record<MeasureKey, number>> = {};
  const out: BodyTableRow[] = rows.map((r) => {
    const diffs: Partial<Record<MeasureKey, number>> = {};
    for (const k of keys) {
      const v = r.values[k];
      if (v == null) continue;
      if (last[k] != null) diffs[k] = round(v - last[k]!, 1);
      last[k] = v;
    }
    return { ...r, diffs };
  });
  return out.filter((r) => Object.keys(r.values).length).reverse();
}

/** Columnas con algún dato (para no mostrar columnas vacías). */
export function usedColumns(rows: readonly BodyTableRow[]): MeasureInfo[] {
  return BODY_TABLE_COLUMNS.filter((c) => rows.some((r) => r.values[c.key] != null));
}

/**
 * Hoja para exportar: cabecera con unidades y una fila por registro o mes (de la más antigua
 * a la más reciente, como se suele leer en una hoja de cálculo).
 */
export function bodyTableSheet(rows: readonly BodyTableRow[], mode: BodyTableMode): (string | number | null)[][] {
  const cols = BODY_TABLE_COLUMNS;
  const head = [mode === "entry" ? "Fecha" : "Mes", ...(mode === "month" ? ["Registros"] : []), ...cols.map((c) => `${c.label} (${c.unit})`)];
  const body = [...rows].reverse().map((r) => [
    mode === "entry" ? r.date : r.date.slice(0, 7),
    ...(mode === "month" ? [r.count] : []),
    ...cols.map((c) => r.values[c.key] ?? null),
  ]);
  return [head, ...body];
}
