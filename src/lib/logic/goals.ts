/**
 * Metas anuales (tanda 6, docs/05 · Metas). Funciones puras: reciben la meta y los datos que ya
 * existen (entrenos, series, actividades, cuerpo y comidas) y calculan el progreso, el ritmo y los
 * periodos cumplidos. No se guarda ningún progreso en la base de datos.
 *
 * Días "yyyy-MM-dd" en hora de Madrid; la semana empieza en lunes.
 * - Semanas de un año: las que empiezan (lunes) dentro de ese año.
 * - Las semanas o meses cuentan desde el periodo en que se creó la meta (o desde el 1 de enero si
 *   se creó antes de empezar el año, p. ej. al copiarla en la revisión anual).
 */
import { sportOf, type SportId } from "./activity";
import { dailyWeights, measureValue, movingAverage7, type BodyEntry } from "./body";
import { addDays, daysBetween, formatKeyMonth, formatKeyShort, startOfMonthKey, startOfWeekKey } from "./dates";
import { periodSummary, type DayData, type Goals, type MealPlan } from "./nutrition";
import { estimatedOneRepMax, formatFixed } from "./training";

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

export const GOAL_KINDS = ["frequency", "distance", "strength", "body", "nutrition"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
export type GoalPeriod = "week" | "month" | "year";
export type FrequencyScope = "gym" | "sport" | "all";
export type StrengthMethod = "max" | "e1rm";
export type BodyMeasure = "weight" | "waist" | "sum";
export type GoalBlock = "training" | "nutrition";

export const GOAL_KIND_LABEL: Record<GoalKind, string> = {
  frequency: "Frecuencia",
  distance: "Distancia",
  strength: "Fuerza",
  body: "Cuerpo",
  nutrition: "Nutrición",
};

export const GOAL_KIND_HINT: Record<GoalKind, string> = {
  frequency: "Entrenar X veces por semana, mes o año",
  distance: "Recorrer X km en un deporte",
  strength: "Llegar a X kg en un ejercicio",
  body: "Llegar a un peso, una cintura o un sumatorio de pliegues",
  nutrition: "Cumplir el plan un % de las semanas o meses",
};

export const PERIOD_LABEL: Record<GoalPeriod, string> = { week: "por semana", month: "por mes", year: "en el año" };
export const MEASURE_LABEL: Record<BodyMeasure, { label: string; unit: string }> = {
  weight: { label: "Peso", unit: "kg" },
  waist: { label: "Cintura", unit: "cm" },
  sum: { label: "Σ pliegues", unit: "mm" },
};
export const METHOD_LABEL: Record<StrengthMethod, string> = { max: "peso máximo levantado", e1rm: "1RM estimado" };

export type Goal = {
  id: string;
  year: number;
  kind: GoalKind;
  period: GoalPeriod;
  target: number;
  scope: FrequencyScope | null;
  sport: SportId | null;
  exerciseId: string | null;
  exerciseName: string | null;
  method: StrengthMethod | null;
  measure: BodyMeasure | null;
  baseline: number | null;
  achievedAt: string | null;
  createdAt: string;
};

export function goalBlock(kind: GoalKind): GoalBlock {
  return kind === "frequency" || kind === "distance" || kind === "strength" ? "training" : "nutrition";
}

/** Datos para calcular el progreso. Cada lista puede venir vacía si no hace falta. */
export type GoalData = {
  workouts: { startedDay: string }[];
  activities: { sport: string; startedDay: string; distanceM: number }[];
  sets: { exerciseId: string | null; exerciseName: string; kg: number; reps: number; day: string }[];
  body: BodyEntry[];
  nutrition: { data: Record<string, DayData>; goals: Goals; plan: MealPlan | null; adherenceTarget: number } | null;
};

export type PeriodResult = { key: string; from: string; to: string; label: string; value: number | null; met: boolean; closed: boolean };

export type GoalProgress = {
  /** Valor actual: sesiones, km, kg, medida o % de periodos cumplidos. null si aún no hay datos. */
  current: number | null;
  unit: string;
  target: number;
  /** 0–1 para la barra. */
  fraction: number;
  /** Lo que falta (en la unidad de la meta), 0 si ya se ha llegado. null sin datos. */
  remaining: number | null;
  /** La meta del año está cumplida. */
  done: boolean;
  /** ¿Va a buen ritmo para cumplirla antes de fin de año? null si no se puede saber. */
  onTrack: boolean | null;
  /** Frase del ritmo en lenguaje sencillo. */
  paceText: string;
  /** Metas semanales o mensuales: periodos cumplidos. */
  periods: { met: number; total: number; current: PeriodResult | null; list: PeriodResult[] } | null;
  /** Claves de los periodos cumplidos (W:…, M:…) y Y:año si la meta del año está cumplida. */
  achievedKeys: string[];
};

/** Fracción de periodos que hay que cumplir para dar por cumplida en el año una meta semanal o mensual. */
export const PERIODIC_YEAR_SHARE = 0.8;

// ─────────────────────────────────────────────
// Textos
// ─────────────────────────────────────────────

const n = (v: number, d = 0) => formatFixed(v, d);
const dec = (v: number) => formatFixed(v, Number.isInteger(v) ? 0 : 1);

export function goalUnit(g: Pick<Goal, "kind" | "measure">): string {
  switch (g.kind) {
    case "frequency":
      return "sesiones";
    case "distance":
      return "km";
    case "strength":
      return "kg";
    case "body":
      return MEASURE_LABEL[g.measure ?? "weight"].unit;
    default:
      return "%";
  }
}

/** «Correr: 3 sesiones por semana», «Press banca: 100 kg (1RM estimado)»… */
export function goalTitle(g: Pick<Goal, "kind" | "period" | "target" | "scope" | "sport" | "exerciseName" | "method" | "measure">): string {
  switch (g.kind) {
    case "frequency": {
      const who = g.scope === "gym" ? "Gimnasio" : g.scope === "sport" ? sportOf(g.sport ?? "other").name : "Entrenar (todo)";
      return `${who}: ${dec(g.target)} ${g.target === 1 ? "sesión" : "sesiones"} ${PERIOD_LABEL[g.period]}`;
    }
    case "distance":
      return `${sportOf(g.sport ?? "other").name}: ${dec(g.target)} km ${PERIOD_LABEL[g.period]}`;
    case "strength":
      return `${g.exerciseName ?? "Ejercicio"}: ${dec(g.target)} kg (${METHOD_LABEL[g.method ?? "max"]})`;
    case "body": {
      const m = MEASURE_LABEL[g.measure ?? "weight"];
      return `${m.label}: llegar a ${dec(g.target)} ${m.unit}${g.measure === "weight" ? " (media de 7 días)" : ""}`;
    }
    default:
      return `Cumplir el plan el ${dec(g.target)} % de ${g.period === "month" ? "los meses" : "las semanas"}`;
  }
}

// ─────────────────────────────────────────────
// Periodos del año
// ─────────────────────────────────────────────

const yearStart = (year: number) => `${year}-01-01`;
const yearEnd = (year: number) => `${year + 1}-01-01`;

/** Primer lunes del año (las semanas del año son las que empiezan en él). */
export function firstMonday(year: number): string {
  const jan1 = yearStart(year);
  const m = startOfWeekKey(jan1);
  return m < jan1 ? addDays(m, 7) : m;
}

/** Último día (excluido) que hace falta leer para cubrir las semanas, meses y el año. */
export function yearDataEnd(year: number): string {
  let last = firstMonday(year);
  while (addDays(last, 7) < yearEnd(year)) last = addDays(last, 7);
  return addDays(last, 7);
}

/** Primer día que cuenta para la meta: el 1 de enero o el día en que se creó. */
export function goalStartDay(g: Pick<Goal, "year" | "createdAt">): string {
  const created = g.createdAt.slice(0, 10);
  return created > yearStart(g.year) ? created : yearStart(g.year);
}

export function periodKey(period: GoalPeriod, from: string): string {
  return period === "week" ? `W:${from}` : period === "month" ? `M:${from.slice(0, 7)}` : `Y:${from.slice(0, 4)}`;
}

/** Semanas o meses del año desde el periodo que contiene `start`. */
export function yearPeriods(year: number, period: "week" | "month", start: string): { from: string; to: string; label: string }[] {
  const out: { from: string; to: string; label: string }[] = [];
  if (period === "week") {
    for (let from = firstMonday(year); from < yearEnd(year); from = addDays(from, 7)) {
      const to = addDays(from, 7);
      if (to <= start) continue;
      out.push({ from, to, label: `Semana del ${formatKeyShort(from)}` });
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const from = startOfMonthKey(yearStart(year), i);
      const to = startOfMonthKey(from, 1);
      if (to <= start) continue;
      out.push({ from, to, label: formatKeyMonth(from) });
    }
  }
  return out;
}

/** Parte del año transcurrida desde que cuenta la meta (0–1). */
export function elapsedShare(g: Pick<Goal, "year" | "createdAt">, today: string): number {
  const start = goalStartDay(g);
  const end = yearEnd(g.year);
  if (today < start) return 0;
  if (today >= end) return 1;
  const total = daysBetween(start, end).length;
  return Math.min(1, (daysBetween(start, today).length + 1) / Math.max(1, total));
}

// ─────────────────────────────────────────────
// Valores de cada tipo
// ─────────────────────────────────────────────

function inRange(day: string, from: string, to: string) {
  return day >= from && day < to;
}

function sessionCount(g: Goal, d: GoalData, from: string, to: string): number {
  const w = g.scope === "sport" ? 0 : d.workouts.filter((x) => inRange(x.startedDay, from, to)).length;
  const a =
    g.scope === "gym"
      ? 0
      : d.activities.filter((x) => inRange(x.startedDay, from, to) && (g.scope === "all" || x.sport === g.sport)).length;
  return w + a;
}

function distanceKm(g: Goal, d: GoalData, from: string, to: string): number {
  const m = d.activities.filter((x) => x.sport === g.sport && inRange(x.startedDay, from, to)).reduce((s, x) => s + x.distanceM, 0);
  return Math.round(m / 100) / 10;
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Mejor marca del ejercicio en [from, to): kg máximo o 1RM estimado (Epley). null si no hay series. */
export function strengthBest(
  g: Pick<Goal, "exerciseId" | "exerciseName" | "method">,
  sets: GoalData["sets"],
  from: string,
  to: string,
): number | null {
  const name = norm(g.exerciseName ?? "");
  let best: number | null = null;
  for (const s of sets) {
    if (!inRange(s.day, from, to) || !(s.kg > 0) || !(s.reps > 0)) continue;
    const same = g.exerciseId ? s.exerciseId === g.exerciseId || (!s.exerciseId && norm(s.exerciseName) === name) : norm(s.exerciseName) === name;
    if (!same) continue;
    const v = g.method === "e1rm" ? estimatedOneRepMax(s.kg, s.reps) : s.kg;
    if (best == null || v > best) best = v;
  }
  return best == null ? null : Math.round(best * 10) / 10;
}

/** Valores de la medida por día (peso: media de 7 días de cada día con peso). */
export function bodySeries(measure: BodyMeasure, entries: readonly BodyEntry[]): { date: string; value: number }[] {
  if (measure === "weight") {
    const daily = dailyWeights(entries);
    return daily.map((d) => ({ date: d.date, value: Math.round(movingAverage7(daily, d.date)! * 10) / 10 }));
  }
  return [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, value: measureValue(e, measure) }))
    .filter((x): x is { date: string; value: number } => x.value != null);
}

/** Valor actual de la medida (el último registrado hasta `today`). */
export function bodyCurrent(measure: BodyMeasure, entries: readonly BodyEntry[], today: string): number | null {
  const s = bodySeries(measure, entries).filter((x) => x.date <= today);
  return s.length ? s[s.length - 1]!.value : null;
}

// ─────────────────────────────────────────────
// Progreso
// ─────────────────────────────────────────────

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Progreso de una meta con los datos existentes. `today` = hoy en Madrid. */
export function goalProgress(g: Goal, d: GoalData, today: string): GoalProgress {
  const unit = goalUnit(g);
  const start = goalStartDay(g);
  const end = yearEnd(g.year);
  const share = elapsedShare(g, today);
  const yearOver = today >= end;

  // Metas semanales o mensuales (frecuencia, distancia y nutrición)
  if (g.period !== "year") {
    const periods = yearPeriods(g.year, g.period, start).filter((p) => p.from <= today);
    const list: PeriodResult[] = periods.map((p) => {
      const closed = p.to <= today;
      let value: number | null;
      let met: boolean;
      if (g.kind === "nutrition") {
        const nu = d.nutrition;
        const pct = nu
          ? periodSummary({ from: p.from, to: p.to, today: addDays(p.to, -1) < today ? addDays(p.to, -1) : today, data: nu.data, goals: nu.goals, plan: nu.plan }).meals.pct
          : null;
        value = pct;
        met = closed && pct != null && nu != null && pct >= nu.adherenceTarget;
      } else {
        value = g.kind === "distance" ? distanceKm(g, d, p.from, p.to) : sessionCount(g, d, p.from, p.to);
        met = value >= g.target;
      }
      return { key: periodKey(g.period, p.from), from: p.from, to: p.to, label: p.label, value, met, closed };
    });
    const current = list.find((p) => !p.closed) ?? null;
    const met = list.filter((p) => p.met).length;

    if (g.kind === "nutrition") {
      // X % de las semanas o meses cerrados con el plan cumplido.
      const closed = list.filter((p) => p.closed);
      const pct = closed.length ? Math.round((met / closed.length) * 100) : null;
      const done = yearOver && pct != null && pct >= g.target;
      const onTrack = pct == null ? null : pct >= g.target;
      return {
        current: pct,
        unit,
        target: g.target,
        fraction: pct == null ? 0 : clamp01(pct / g.target),
        remaining: pct == null ? null : Math.max(0, g.target - pct),
        done,
        onTrack,
        paceText:
          pct == null
            ? `Aún no ha terminado ${g.period === "month" ? "ningún mes" : "ninguna semana"} desde que creaste la meta.`
            : `${met} de ${closed.length} ${g.period === "month" ? "meses" : "semanas"} con el plan cumplido (${pct} %).${
                yearOver ? "" : onTrack ? " Vas a buen ritmo." : " Vas por debajo: cuida las próximas."
              }`,
        periods: { met, total: closed.length, current, list },
        achievedKeys: [...list.filter((p) => p.met).map((p) => p.key), ...(done ? [periodKey("year", start)] : [])],
      };
    }

    // Frecuencia o distancia por semana o mes: cuenta el actual si ya está cumplido.
    const total = list.filter((p) => p.closed || p.met).length;
    const rate = total ? met / total : null;
    const allPeriods = yearPeriods(g.year, g.period, start).length;
    const done = met >= Math.ceil(allPeriods * PERIODIC_YEAR_SHARE);
    const cur = current?.value ?? 0;
    const word = g.period === "month" ? (total === 1 ? "mes" : "meses") : total === 1 ? "semana" : "semanas";
    return {
      current: cur,
      unit,
      target: g.target,
      fraction: clamp01(cur / g.target),
      remaining: Math.max(0, Math.round((g.target - cur) * 10) / 10),
      done,
      onTrack: rate == null ? null : rate >= PERIODIC_YEAR_SHARE,
      paceText:
        total === 0
          ? `Aún no ha terminado ${g.period === "month" ? "ningún mes" : "ninguna semana"} desde que creaste la meta.`
          : `Cumplida ${met} de ${total} ${word} (${Math.round((rate ?? 0) * 100)} %).${
              yearOver ? "" : rate! >= PERIODIC_YEAR_SHARE ? " Vas a buen ritmo." : " Vas por debajo del 80 %: intenta no fallar las próximas."
            }`,
      periods: { met, total, current, list },
      achievedKeys: [...list.filter((p) => p.met).map((p) => p.key), ...(done ? [periodKey("year", start)] : [])],
    };
  }

  // Metas del año acumuladas (frecuencia o distancia en el año)
  if (g.kind === "frequency" || g.kind === "distance") {
    const cur = g.kind === "distance" ? distanceKm(g, d, start, end) : sessionCount(g, d, start, end);
    const done = cur >= g.target;
    const expected = g.target * share;
    const projection = share > 0.02 ? cur / share : null;
    const onTrack = done ? true : share === 0 ? null : cur >= expected;
    return {
      current: cur,
      unit,
      target: g.target,
      fraction: clamp01(cur / g.target),
      remaining: Math.max(0, Math.round((g.target - cur) * 10) / 10),
      done,
      onTrack,
      paceText: done
        ? "¡Meta cumplida!"
        : yearOver
          ? `Llegaste a ${dec(cur)} de ${dec(g.target)} ${unit}.`
          : projection == null
            ? "Acabas de empezar: en unos días verás el ritmo."
            : `${onTrack ? "Vas a buen ritmo" : "Vas por detrás del ritmo"}: a este paso, unos ${n(projection, g.kind === "distance" ? 0 : 0)} ${unit} a fin de año (harían falta ${n(expected, g.kind === "distance" ? 1 : 0)} hoy).`,
      periods: null,
      achievedKeys: done ? [periodKey("year", start)] : [],
    };
  }

  // Fuerza o cuerpo: llegar a un valor
  let cur: number | null;
  let reachedValue: number | null = null;
  let down = false;
  let base = g.baseline;
  if (g.kind === "strength") {
    cur = strengthBest(g, d.sets, start, end);
    reachedValue = cur;
  } else {
    const measure = g.measure ?? "weight";
    const series = bodySeries(measure, d.body);
    cur = bodyCurrent(measure, d.body, yearOver ? addDays(end, -1) : today);
    const inYear = series.filter((x) => x.date >= start && x.date < end);
    if (base == null) base = inYear[0]?.value ?? cur;
    down = base != null ? base > g.target : false;
    // Cuenta como cumplida si en algún momento del año se llegó al valor.
    reachedValue = inYear.length ? (down ? Math.min(...inYear.map((x) => x.value)) : Math.max(...inYear.map((x) => x.value))) : null;
  }
  const reached = (v: number | null) => v != null && (down ? v <= g.target : v >= g.target);
  const done = reached(reachedValue) || g.achievedAt != null;
  const remaining = cur == null ? null : reached(cur) ? 0 : Math.round(Math.abs(g.target - cur) * 10) / 10;

  let fraction: number;
  if (cur == null) fraction = 0;
  else if (g.kind === "strength") fraction = clamp01(cur / g.target);
  else if (base == null || base === g.target) fraction = reached(cur) ? 1 : 0;
  else fraction = clamp01((base - cur) / (base - g.target));

  let onTrack: boolean | null = null;
  if (done) onTrack = true;
  else if (cur != null && base != null && share > 0) {
    const expected = base + (g.target - base) * share;
    onTrack = down ? cur <= expected : cur >= expected;
  }
  const u = unit;
  return {
    current: cur,
    unit,
    target: g.target,
    fraction: done && g.kind === "strength" ? 1 : fraction,
    remaining,
    done,
    onTrack,
    paceText:
      cur == null
        ? g.kind === "strength"
          ? "Aún no hay series de este ejercicio este año."
          : "Aún no hay registros de esta medida."
        : done
          ? "¡Meta cumplida!"
          : yearOver
            ? `Te quedaste a ${dec(remaining ?? 0)} ${u}.`
            : onTrack == null
              ? `Te faltan ${dec(remaining ?? 0)} ${u}.`
              : `Te faltan ${dec(remaining ?? 0)} ${u}. ${onTrack ? "Vas a buen ritmo para llegar antes de fin de año." : "Vas por detrás del ritmo para llegar a fin de año."}`,
    periods: null,
    achievedKeys: done ? [periodKey("year", start)] : [],
  };
}

/**
 * Claves que se pueden celebrar ahora (al guardar un registro): el año, el periodo en curso y,
 * en nutrición, el último periodo cerrado. Así no se celebran de golpe periodos antiguos.
 */
export function celebratableKeys(g: Goal, p: GoalProgress, today: string): string[] {
  const keys = new Set(p.achievedKeys);
  const out: string[] = [];
  const yearKey = `Y:${g.year}`;
  if (keys.has(yearKey) && !g.achievedAt) out.push(yearKey);
  if (p.periods) {
    const list = p.periods.list;
    const cur = list.find((x) => x.from <= today && today < x.to);
    if (cur && keys.has(cur.key)) out.push(cur.key);
    const lastClosed = [...list].reverse().find((x) => x.closed);
    if (g.kind === "nutrition" && lastClosed && keys.has(lastClosed.key)) out.push(lastClosed.key);
  }
  return out;
}

/** Texto de la celebración de un periodo o del año. */
export function celebrationText(g: Goal, key: string): string {
  if (key.startsWith("Y:")) return `Has cumplido tu meta de ${g.year}: ${goalTitle(g)}.`;
  if (key.startsWith("W:")) return `Semana cumplida: ${goalTitle(g)}.`;
  return `Mes cumplido: ${goalTitle(g)}.`;
}

/** Valores propuestos al copiar una meta al año siguiente (el mismo objetivo). */
export function copyTarget(g: Goal): number {
  return g.target;
}

/** Resumen corto del progreso para listas y la tarjeta de Hoy. */
export function progressLine(g: Goal, p: GoalProgress): string {
  if (p.current == null) return p.paceText;
  if (g.period !== "year" && g.kind !== "nutrition") {
    const cur = p.periods?.current;
    return `${g.period === "month" ? "Este mes" : "Esta semana"}: ${dec(cur?.value ?? 0)} de ${dec(g.target)} ${p.unit}`;
  }
  if (g.kind === "nutrition") return `${dec(p.current)} % de ${dec(g.target)} %`;
  return `${dec(p.current)} de ${dec(g.target)} ${p.unit}`;
}
