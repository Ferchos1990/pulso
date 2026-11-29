/**
 * Lógica de Cuerpo portada de legacy/pulso-v1.html (ver docs/05, sección Cuerpo).
 * Funciones puras: reciben datos y devuelven resultados, sin base de datos ni navegador.
 */
import { addDays, startOfMonthKey, startOfWeekKey } from "./dates";
import { average, type Period } from "./periods";

// ─────────────────────────────────────────────
// Medidas
// ─────────────────────────────────────────────

/** Pliegues ISAK (claves de `body_measurements.skinfolds`, en mm). */
export const SKINFOLD_SITES = [
  "subscapular",
  "biceps",
  "triceps",
  "supraspinale",
  "iliac_crest",
  "abdominal",
  "front_thigh",
  "medial_calf",
] as const;
export type SkinfoldSite = (typeof SKINFOLD_SITES)[number];

export const SKINFOLD_LABEL: Record<SkinfoldSite, string> = {
  subscapular: "Subescapular",
  biceps: "Bicipital",
  triceps: "Tricipital",
  supraspinale: "Supraespinal",
  iliac_crest: "Cresta ilíaca",
  abdominal: "Abdominal",
  front_thigh: "Muslo anterior",
  medial_calf: "Pierna medial",
};

/** Medidas «generales» (columnas propias + suma de pliegues). */
export const BODY_FIELDS = ["weight", "fat", "waist", "chest", "hip", "arm", "thigh"] as const;
export type BodyField = (typeof BODY_FIELDS)[number];

/** Todo lo que se puede graficar. */
export type MeasureKey = BodyField | "sum" | SkinfoldSite;

export type MeasureInfo = { key: MeasureKey; label: string; unit: string; max: number };

export const MEASURES: readonly MeasureInfo[] = [
  { key: "weight", label: "Peso", unit: "kg", max: 400 },
  { key: "fat", label: "Grasa corporal", unit: "%", max: 75 },
  { key: "waist", label: "Cintura", unit: "cm", max: 300 },
  { key: "chest", label: "Pecho", unit: "cm", max: 300 },
  { key: "hip", label: "Cadera", unit: "cm", max: 300 },
  { key: "arm", label: "Brazo", unit: "cm", max: 150 },
  { key: "thigh", label: "Muslo", unit: "cm", max: 200 },
  { key: "sum", label: "Suma de pliegues", unit: "mm", max: 800 },
];

export const SKINFOLD_MEASURES: readonly MeasureInfo[] = SKINFOLD_SITES.map((k) => ({
  key: k,
  label: SKINFOLD_LABEL[k],
  unit: "mm",
  max: 100,
}));

export const ALL_MEASURES: readonly MeasureInfo[] = [...MEASURES, ...SKINFOLD_MEASURES];

export function measureInfo(key: string): MeasureInfo | undefined {
  return ALL_MEASURES.find((m) => m.key === key);
}

/** Medidas que no son peso (cuentan para el aviso de «medidas»). */
export const NON_WEIGHT_KEYS: readonly MeasureKey[] = MEASURES.slice(1).map((m) => m.key);

export type BodyEntry = {
  id: string;
  /** Día "yyyy-MM-dd". */
  date: string;
  weight: number | null;
  fat: number | null;
  waist: number | null;
  chest: number | null;
  hip: number | null;
  arm: number | null;
  thigh: number | null;
  skinfolds: Partial<Record<SkinfoldSite, number>>;
  /** Suma de los pliegues registrados (mm) o null. */
  sum: number | null;
  notes?: string | null;
  /** true si lo registró un profesional en consulta. */
  byPro?: boolean;
  /** Quién lo registró (id de perfil). */
  createdBy?: string;
};

/** Valor de una medida en un registro (null si no está). */
export function measureValue(e: BodyEntry, key: MeasureKey): number | null {
  if ((SKINFOLD_SITES as readonly string[]).includes(key)) return e.skinfolds[key as SkinfoldSite] ?? null;
  const v = e[key as BodyField | "sum"];
  return v == null || !(v > 0) ? null : v;
}

/** Suma de los pliegues registrados (como en v1, aunque falte alguno). null si no hay ninguno. */
export function skinfoldSum(folds: Partial<Record<SkinfoldSite, number | null | undefined>>): number | null {
  const vals = SKINFOLD_SITES.map((k) => folds[k]).filter((v): v is number => typeof v === "number" && v > 0);
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) * 10) / 10;
}

/** Ordena por fecha ascendente (y por id para desempatar). */
export function sortEntries(entries: readonly BodyEntry[]): BodyEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

// ─────────────────────────────────────────────
// Peso: último y variación
// ─────────────────────────────────────────────

export type WeightSummary = {
  last: { date: string; weight: number } | null;
  /** Variación frente al último registro de hace al menos 7 / 30 días (null si no hay). */
  change7: number | null;
  change30: number | null;
};

/**
 * Último peso y variación a 7 y 30 días (como en v1): se compara con el último registro
 * de peso con fecha igual o anterior a hoy − N días.
 */
export function weightSummary(entries: readonly BodyEntry[], today: string): WeightSummary {
  const ws = sortEntries(entries).filter((e) => e.weight && e.weight > 0);
  const last = ws[ws.length - 1];
  if (!last) return { last: null, change7: null, change30: null };
  const ago = (days: number) => {
    const lim = addDays(today, -days);
    const c = ws.filter((e) => e.date <= lim);
    return c[c.length - 1];
  };
  const diff = (b: BodyEntry | undefined) => (b ? Math.round((last.weight! - b.weight!) * 10) / 10 : null);
  return { last: { date: last.date, weight: last.weight! }, change7: diff(ago(7)), change30: diff(ago(30)) };
}

/** Último peso registrado (para las kcal estimadas). */
export function latestWeight(entries: readonly BodyEntry[]): number | null {
  return weightSummary(entries, "9999-12-31").last?.weight ?? null;
}

// ─────────────────────────────────────────────
// Recordatorios
// ─────────────────────────────────────────────

export type CheckinFreq = "weekly" | "monthly" | "off";

export const CHECKIN_LABEL: Record<CheckinFreq, string> = { weekly: "Semanal", monthly: "Mensual", off: "Sin aviso" };

/**
 * ¿Toca registrar? (freqDue de v1). Semanal: el último registro es anterior al lunes de esta
 * semana. Mensual: anterior al día 1 del mes. Sin registros: toca. Sin aviso: nunca.
 */
export function checkinDue(freq: CheckinFreq, lastDate: string | null, today: string): boolean {
  if (freq === "off") return false;
  if (!lastDate) return true;
  return lastDate < (freq === "weekly" ? startOfWeekKey(today) : startOfMonthKey(today));
}

/** Fecha del último registro que tenga alguna de las medidas. */
export function lastDateWith(entries: readonly BodyEntry[], keys: readonly MeasureKey[]): string | null {
  let last: string | null = null;
  for (const e of entries) {
    if (keys.some((k) => measureValue(e, k) != null) && (!last || e.date > last)) last = e.date;
  }
  return last;
}

export type CheckinReminder = { weight: boolean; measures: boolean; title: string; text: string; mode: "weight" | "measures" | "all" } | null;

/** Aviso de seguimiento para Hoy y Cuerpo (checkinBanner de v1). */
export function checkinReminder(
  entries: readonly BodyEntry[],
  weightFreq: CheckinFreq,
  measuresFreq: CheckinFreq,
  today: string,
): CheckinReminder {
  const weight = checkinDue(weightFreq, lastDateWith(entries, ["weight"]), today);
  const measures = checkinDue(measuresFreq, lastDateWith(entries, NON_WEIGHT_KEYS), today);
  if (!weight && !measures) return null;
  const per = (f: CheckinFreq) => (f === "weekly" ? "esta semana" : "este mes");
  if (weight && measures) {
    return {
      weight,
      measures,
      mode: "all",
      title: "Toca pesarte y registrar medidas",
      text: `Aún no has registrado el peso ${per(weightFreq)} ni las medidas ${per(measuresFreq)}.`,
    };
  }
  if (weight) {
    return {
      weight,
      measures,
      mode: "weight",
      title: `Toca tu pesaje ${weightFreq === "weekly" ? "semanal" : "mensual"}`,
      text: `Aún no te has pesado ${per(weightFreq)}.`,
    };
  }
  return {
    weight,
    measures,
    mode: "measures",
    title: `Toca registrar medidas (${measuresFreq === "weekly" ? "semanal" : "mensual"})`,
    text: `Aún no has registrado tus medidas ${per(measuresFreq)}.`,
  };
}

// ─────────────────────────────────────────────
// Evolución
// ─────────────────────────────────────────────

/** Media de una medida en cada periodo (null si no hay registros en él). */
export function periodAverages(entries: readonly BodyEntry[], periods: readonly Period[], key: MeasureKey): (number | null)[] {
  return periods.map((p) => {
    const vals = entries
      .filter((e) => e.date >= p.from && e.date < p.to)
      .map((e) => measureValue(e, key))
      .filter((v): v is number => v != null);
    const avg = average(vals);
    return avg == null ? null : Math.round(avg * 10) / 10;
  });
}

/** Serie «cada registro»: los últimos `limit` registros que tienen la medida. */
export function measureSeries(entries: readonly BodyEntry[], key: MeasureKey, limit = 40): { date: string; value: number }[] {
  return sortEntries(entries)
    .map((e) => ({ date: e.date, value: measureValue(e, key) }))
    .filter((x): x is { date: string; value: number } => x.value != null)
    .slice(-limit);
}

/** Primer y último valor de una medida y su cambio (para los mini gráficos y la lista). */
export function measureTrend(
  entries: readonly BodyEntry[],
  key: MeasureKey,
): { first: { date: string; value: number }; last: { date: string; value: number }; change: number; count: number } | null {
  const s = measureSeries(entries, key, Infinity);
  if (!s.length) return null;
  const first = s[0]!;
  const last = s[s.length - 1]!;
  return { first, last, change: Math.round((last.value - first.value) * 10) / 10, count: s.length };
}

export type FollowRow = {
  period: Period;
  /** Medias del periodo de cada medida (solo las que hay). */
  values: Partial<Record<MeasureKey, number>>;
  /** Variación del peso medio frente al periodo anterior con peso. */
  weightChange: number | null;
};

/** Tabla de seguimiento: periodos con registros, del más reciente al más antiguo (máx. `limit`). */
export function followTable(entries: readonly BodyEntry[], periods: readonly Period[], limit = 8): FollowRow[] {
  const keys = MEASURES.map((m) => m.key);
  const avgs = Object.fromEntries(keys.map((k) => [k, periodAverages(entries, periods, k)])) as Record<MeasureKey, (number | null)[]>;
  const rows: FollowRow[] = [];
  for (let i = periods.length - 1; i >= 0 && rows.length < limit; i--) {
    const values: Partial<Record<MeasureKey, number>> = {};
    for (const k of keys) {
      const v = avgs[k][i];
      if (v != null) values[k] = v;
    }
    if (!Object.keys(values).length) continue;
    let prev: number | null = null;
    for (let j = i - 1; j >= 0; j--) {
      if (avgs.weight[j] != null) {
        prev = avgs.weight[j]!;
        break;
      }
    }
    const weightChange = values.weight != null && prev != null ? Math.round((values.weight - prev) * 10) / 10 : null;
    rows.push({ period: periods[i]!, values, weightChange });
  }
  return rows;
}

/**
 * Serie «cada registro» de una o dos medidas alineadas por fecha (para compararlas): los
 * últimos `limit` registros que tienen alguna de ellas.
 */
export function alignedSeries(
  entries: readonly BodyEntry[],
  keys: readonly MeasureKey[],
  limit = 40,
): { dates: string[]; values: (number | null)[][] } {
  const rows = sortEntries(entries)
    .map((e) => ({ date: e.date, vals: keys.map((k) => measureValue(e, k)) }))
    .filter((r) => r.vals.some((v) => v != null))
    .slice(-limit);
  return { dates: rows.map((r) => r.date), values: keys.map((_, i) => rows.map((r) => r.vals[i] ?? null)) };
}

// ─────────────────────────────────────────────
// Peso: media móvil de 7 días (tanda 4)
// ─────────────────────────────────────────────

/** Peso de cada día (media si hay varios registros ese día), ordenado por fecha. */
export function dailyWeights(entries: readonly BodyEntry[]): { date: string; weight: number }[] {
  const byDay = new Map<string, number[]>();
  for (const e of entries) {
    if (!e.weight || !(e.weight > 0)) continue;
    const list = byDay.get(e.date) ?? [];
    list.push(e.weight);
    byDay.set(e.date, list);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, ws]) => ({ date, weight: ws.reduce((a, b) => a + b, 0) / ws.length }));
}

/**
 * Media de 7 días en `day`: media de los pesos diarios de [day − 6, day]. null si no hay ningún
 * peso en esos 7 días. Suaviza las subidas y bajadas de un día a otro (agua, sal, digestión).
 */
export function movingAverage7(daily: readonly { date: string; weight: number }[], day: string): number | null {
  const from = addDays(day, -6);
  const vals = daily.filter((d) => d.date >= from && d.date <= day).map((d) => d.weight);
  if (!vals.length) return null;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
}

/** Media de 7 días en cada una de las fechas pedidas (para dibujarla junto a cada registro). */
export function movingAverageSeries(entries: readonly BodyEntry[], dates: readonly string[]): (number | null)[] {
  const daily = dailyWeights(entries);
  return dates.map((d) => {
    const v = movingAverage7(daily, d);
    return v == null ? null : Math.round(v * 10) / 10;
  });
}

export type WeightTrend = {
  /** Último día con peso y la media de 7 días en ese día. */
  last: { date: string; weight: number; average: number } | null;
  /** Variación de la media de 7 días frente a la de hace 7 y 30 días (null si entonces no había). */
  change7: number | null;
  change30: number | null;
};

/**
 * Variación calculada sobre la media de 7 días (no sobre el peso de un solo día): compara la media
 * del último día con peso con la media de 7 y 30 días antes.
 */
export function weightTrend(entries: readonly BodyEntry[]): WeightTrend {
  const daily = dailyWeights(entries);
  const lastDay = daily[daily.length - 1];
  if (!lastDay) return { last: null, change7: null, change30: null };
  const avg = movingAverage7(daily, lastDay.date)!;
  const diff = (days: number) => {
    const before = movingAverage7(daily, addDays(lastDay.date, -days));
    return before == null ? null : Math.round((avg - before) * 10) / 10;
  };
  return {
    last: { date: lastDay.date, weight: Math.round(lastDay.weight * 10) / 10, average: Math.round(avg * 10) / 10 },
    change7: diff(7),
    change30: diff(30),
  };
}

/** Último valor de una medida con su fecha y el cambio frente al registro anterior que la tenga. */
export function lastMeasure(entries: readonly BodyEntry[], key: MeasureKey): { date: string; value: number; change: number | null } | null {
  const s = measureSeries(entries, key, Infinity);
  const last = s[s.length - 1];
  if (!last) return null;
  const prev = s[s.length - 2];
  return { date: last.date, value: last.value, change: prev ? Math.round((last.value - prev.value) * 10) / 10 : null };
}
