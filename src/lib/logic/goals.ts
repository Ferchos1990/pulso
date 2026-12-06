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
import { addDays, daysBetween, formatKeyMonth, formatKeyShort, isoToMadrid, startOfMonthKey, startOfWeekKey } from "./dates";
import { periodSummary, type DayData, type Goals, type MealPlan } from "./nutrition";
import { estimatedOneRepMax, formatFixed } from "./training";

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

export const GOAL_KINDS = ["frequency", "distance", "strength", "body", "nutrition", "free"] as const;
/** Tipos que se ofrecen al crear una meta, en este orden. «nutrition» ya no se crea (los objetivos
 * nutricionales están en Ajustes); las antiguas se siguen mostrando. */
export const NEW_GOAL_KINDS = ["body", "distance", "strength", "frequency", "free"] as const satisfies readonly GoalKind[];
export type GoalKind = (typeof GOAL_KINDS)[number];
export type GoalPeriod = "week" | "month" | "year";
export type FrequencyScope = "gym" | "sport" | "all";
export type StrengthMethod = "max" | "e1rm";
export type BodyMeasure = "weight" | "waist" | "sum";
export type GoalBlock = "training" | "nutrition";

export const GOAL_KIND_LABEL: Record<GoalKind, string> = {
  frequency: "Constancia",
  distance: "Distancia",
  strength: "Fuerza",
  body: "Cuerpo",
  nutrition: "Nutrición",
  free: "Meta libre",
};

export const GOAL_KIND_HINT: Record<GoalKind, string> = {
  frequency: "Entrenar 3 veces por semana, 12 al mes o 150 en el año",
  distance: "Correr 100 km en el año, remar 20 km al mes…",
  strength: "Levantar 80 kg en press banca",
  body: "Bajar 2 kg, subir a 70 kg, bajar la cintura o los pliegues",
  nutrition: "Cumplir el plan un % de las semanas o meses",
  free: "Lo que quieras: «Correr una maratón». La marcas tú como cumplida",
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
  /** Meta libre: texto, fecha límite opcional ("yyyy-MM-dd") y pasos hechos (target = pasos). */
  title?: string | null;
  deadline?: string | null;
  stepsDone?: number;
};

/** Bloque de permisos del profesional. Las metas libres no las ve nunca (RLS). */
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
    case "free":
      return "pasos";
    default:
      return "%";
  }
}

/** «Correr: 3 sesiones por semana», «Press banca: 100 kg (1RM estimado)»… */
export function goalTitle(
  g: Pick<Goal, "kind" | "period" | "target" | "scope" | "sport" | "exerciseName" | "method" | "measure"> &
    Partial<Pick<Goal, "baseline" | "title">>,
): string {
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
      const avg = g.measure === "weight" ? " (media de 7 días)" : "";
      const diff = g.baseline == null ? 0 : Math.round(Math.abs(g.target - g.baseline) * 10) / 10;
      if (diff > 0) {
        const verb = g.target < g.baseline! ? "bajar" : "subir";
        return `${m.label}: ${verb} ${dec(diff)} ${m.unit}, hasta ${dec(g.target)} ${m.unit}${avg}`;
      }
      return `${m.label}: llegar a ${dec(g.target)} ${m.unit}${avg}`;
    }
    case "free":
      return g.title?.trim() || "Meta libre";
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

/** Día de Madrid de un momento (timestamptz); si ya es un día "yyyy-MM-dd", se deja igual. */
export function madridDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : isoToMadrid(d).date;
}

/** Primer día que cuenta para la meta: el 1 de enero o el día en que se creó. */
export function goalStartDay(g: Pick<Goal, "year" | "createdAt">): string {
  // Día de Madrid (no UTC): una meta creada a las 00:30 cuenta desde ese día, no desde el anterior.
  const created = madridDay(g.createdAt);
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
  if (g.kind === "free") return freeProgress(g, today);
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

/** Pasos de una meta libre (0 si no tiene pasos: target = 1). */
export function freeSteps(g: Pick<Goal, "kind" | "target">): number {
  return g.kind === "free" && g.target > 1 ? Math.round(g.target) : 0;
}

/** Meta libre: la marca el usuario; progreso opcional por pasos y fecha límite opcional. */
export function freeProgress(g: Goal, today: string): GoalProgress {
  const steps = freeSteps(g);
  const doneSteps = Math.min(steps, g.stepsDone ?? 0);
  const done = g.achievedAt != null;
  const yearOver = today >= yearEnd(g.year);
  let paceText: string;
  if (done) paceText = "¡Meta cumplida!";
  else if (g.deadline) {
    const left = g.deadline < today ? -1 : daysBetween(today, g.deadline).length;
    paceText =
      left < 0
        ? `La fecha límite era el ${formatKeyShort(g.deadline)}. Puedes marcarla igualmente cuando la cumplas.`
        : left === 0
          ? "La fecha límite es hoy."
          : `Fecha límite: ${formatKeyShort(g.deadline)} (${left === 1 ? "queda 1 día" : `quedan ${left} días`}).`;
  } else paceText = yearOver ? "No se marcó como cumplida." : "Márcala como cumplida cuando la consigas.";
  return {
    current: steps ? doneSteps : done ? 1 : 0,
    unit: steps ? "pasos" : "",
    target: steps || 1,
    fraction: done ? 1 : steps ? clamp01(doneSteps / steps) : 0,
    remaining: null,
    done,
    onTrack: null,
    paceText,
    periods: null,
    achievedKeys: done ? [periodKey("year", goalStartDay(g))] : [],
  };
}

/**
 * Lee «bajar 2 kg», «perder 1,5», «subir 3 kg», «-2», «+1», «llegar a 75» o «75 kg».
 * Devuelve un cambio relativo (con signo) o un valor absoluto. null si no se entiende.
 */
export function parseBodyTarget(text: string): { change: number } | { value: number } | null {
  const t = norm(text).replace(/\s+/g, " ");
  const m = t.match(/^(bajar|perder|adelgazar|quitar|subir|ganar|engordar|llegar a|hasta|[+-])?\s*(\d+(?:[.,]\d+)?)\s*(kg|kilos?|cm|mm)?(?: de \w+)?$/);
  if (!m) return null;
  const v = Number(m[2]!.replace(",", "."));
  if (!Number.isFinite(v) || v <= 0) return null;
  const verb = m[1];
  if (verb === "bajar" || verb === "perder" || verb === "adelgazar" || verb === "quitar" || verb === "-") return { change: -v };
  if (verb === "subir" || verb === "ganar" || verb === "engordar" || verb === "+") return { change: v };
  return { value: v };
}

/** Valor objetivo absoluto a partir de lo escrito y del valor actual (redondeado a 0,1). */
export function resolveBodyTarget(parsed: { change: number } | { value: number }, current: number | null): number | null {
  if ("value" in parsed) return parsed.value;
  if (current == null) return null;
  const v = Math.round((current + parsed.change) * 10) / 10;
  return v > 0 ? v : null;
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
  if (g.kind === "free") {
    const steps = freeSteps(g);
    if (steps) return `${dec(p.current ?? 0)} de ${steps} pasos`;
    return p.done ? "Cumplida" : g.deadline ? `Antes del ${formatKeyShort(g.deadline)}` : "Sin fecha límite";
  }
  if (p.current == null) return p.paceText;
  if (g.period !== "year" && g.kind !== "nutrition") {
    const cur = p.periods?.current;
    return `${g.period === "month" ? "Este mes" : "Esta semana"}: ${dec(cur?.value ?? 0)} de ${dec(g.target)} ${p.unit}`;
  }
  if (g.kind === "nutrition") return `${dec(p.current)} % de ${dec(g.target)} %`;
  return `${dec(p.current)} de ${dec(g.target)} ${p.unit}`;
}

// ─────────────────────────────────────────────
// Pantalla de Metas (tanda 7): lista compacta, detalle y Hoy
// ─────────────────────────────────────────────

/** Verbo corto de cada deporte para los nombres cortos («Correr 100 km»). */
const SPORT_VERB: Record<SportId, string> = {
  run: "Correr",
  row: "Remar",
  bike: "Ir en bici",
  walk: "Caminar",
  sail: "Navegar",
  padel: "Jugar al pádel",
  swim: "Nadar",
  other: "Hacer actividad",
};

const SHORT_PERIOD: Record<GoalPeriod, string> = { week: " por semana", month: " al mes", year: "" };
const MEASURE_OF: Record<BodyMeasure, string> = { weight: "", waist: " de cintura", sum: " de pliegues" };

/**
 * Nombre corto para la lista: «Correr 100 km», «Bajar 2 kg», «Press banca 80 kg»,
 * «Entrenar 3 veces por semana» o el texto de la meta libre. El año ya se ve en la cabecera,
 * así que las metas del año no lo repiten.
 */
export function goalShortTitle(
  g: Pick<Goal, "kind" | "period" | "target" | "scope" | "sport" | "exerciseName" | "method" | "measure"> &
    Partial<Pick<Goal, "baseline" | "title">>,
): string {
  switch (g.kind) {
    case "frequency": {
      const who = g.scope === "gym" ? "Ir al gimnasio" : g.scope === "sport" ? SPORT_VERB[g.sport ?? "other"] : "Entrenar";
      return `${who} ${dec(g.target)} ${g.target === 1 ? "vez" : "veces"}${SHORT_PERIOD[g.period]}`;
    }
    case "distance":
      return `${SPORT_VERB[g.sport ?? "other"]} ${dec(g.target)} km${SHORT_PERIOD[g.period]}`;
    case "strength":
      return `${g.exerciseName ?? "Ejercicio"} ${dec(g.target)} kg${g.method === "e1rm" ? " (1RM)" : ""}`;
    case "body": {
      const measure = g.measure ?? "weight";
      const unit = MEASURE_LABEL[measure].unit;
      const diff = g.baseline == null ? 0 : Math.round(Math.abs(g.target - g.baseline) * 10) / 10;
      if (diff > 0) return `${g.target < g.baseline! ? "Bajar" : "Subir"} ${dec(diff)} ${unit}${MEASURE_OF[measure]}`;
      return `Llegar a ${dec(g.target)} ${unit}${MEASURE_OF[measure]}`;
    }
    case "free":
      return g.title?.trim() || "Meta libre";
    default:
      return `Plan cumplido el ${dec(g.target)} % de ${g.period === "month" ? "los meses" : "las semanas"}`;
  }
}

/**
 * Valor actual sobre el objetivo, a la derecha de la fila: «62 / 100 km», «2 / 3» (constancia:
 * el periodo en curso), «0,6 / 2 kg» (bajar o subir: lo conseguido desde el valor de partida),
 * «2 / 4 pasos». Sin datos: «— / 100 km». Meta libre sin pasos: cadena vacía.
 */
export function goalValueText(g: Goal, p: GoalProgress): string {
  const slash = (cur: number | null, target: number, unit: string) => `${cur == null ? "—" : dec(cur)} / ${dec(target)}${unit ? ` ${unit}` : ""}`;
  switch (g.kind) {
    case "free": {
      const steps = freeSteps(g);
      return steps ? `${Math.min(steps, g.stepsDone ?? 0)} / ${steps} pasos` : "";
    }
    case "nutrition":
      return slash(p.current, g.target, "%");
    case "frequency":
    case "distance": {
      const unit = g.kind === "distance" ? "km" : "";
      if (g.period === "year") return slash(p.current, g.target, unit);
      return slash(p.periods?.current?.value ?? 0, g.target, unit);
    }
    case "strength":
      return slash(p.current, g.target, "kg");
    case "body": {
      const unit = p.unit;
      const base = g.baseline;
      if (base == null || base === g.target) return `${p.current == null ? "—" : dec(p.current)} → ${dec(g.target)} ${unit}`;
      const goalDiff = Math.round(Math.abs(g.target - base) * 10) / 10;
      if (p.current == null) return slash(null, goalDiff, unit);
      const moved = g.target < base ? base - p.current : p.current - base;
      return slash(Math.max(0, Math.round(moved * 10) / 10), goalDiff, unit);
    }
  }
}

export type GoalStatus = "done" | "onTrack" | "behind" | "pending";

/** Estado para el color de la barra: verde cumplida o a buen ritmo, naranja por detrás, gris si no se sabe. */
export function goalStatus(p: Pick<GoalProgress, "done" | "onTrack">): GoalStatus {
  if (p.done) return "done";
  if (p.onTrack == null) return "pending";
  return p.onTrack ? "onTrack" : "behind";
}

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  done: "Cumplida",
  onTrack: "A buen ritmo",
  behind: "Por detrás",
  pending: "En curso",
};

export type GoalsSummary = { total: number; done: number; onTrack: number; behind: number; fraction: number };

/** Resumen del año: cumplidas, a buen ritmo (sin contar las cumplidas) y progreso medio (0–1). */
export function goalsSummary(items: readonly { progress: Pick<GoalProgress, "done" | "onTrack" | "fraction"> }[]): GoalsSummary {
  let done = 0;
  let onTrack = 0;
  let behind = 0;
  let sum = 0;
  for (const { progress: p } of items) {
    const st = goalStatus(p);
    if (st === "done") done++;
    else if (st === "onTrack") onTrack++;
    else if (st === "behind") behind++;
    sum += p.done ? 1 : clamp01(p.fraction);
  }
  return { total: items.length, done, onTrack, behind, fraction: items.length ? sum / items.length : 0 };
}

/** «3 de 8 metas cumplidas · 2 van a buen ritmo». */
export function goalsSummaryText(s: GoalsSummary): string {
  const head = `${s.done} de ${s.total} ${s.total === 1 ? "meta cumplida" : "metas cumplidas"}`;
  if (!s.onTrack) return head;
  return `${head} · ${s.onTrack} ${s.onTrack === 1 ? "va" : "van"} a buen ritmo`;
}

/** Las `n` metas sin cumplir más cerca de conseguirse (mayor fracción), para Hoy. */
export function closestGoals<T extends { progress: Pick<GoalProgress, "done" | "fraction"> }>(items: readonly T[], n = 3): T[] {
  return items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => !it.progress.done)
    .sort((a, b) => b.it.progress.fraction - a.it.progress.fraction || a.i - b.i)
    .slice(0, n)
    .map(({ it }) => it);
}

/** Días que quedan del año de la meta contando hoy (0 si ya terminó). */
function daysLeftInYear(g: Pick<Goal, "year">, today: string): number {
  const end = yearEnd(g.year);
  if (today >= end) return 0;
  const from = today < yearStart(g.year) ? yearStart(g.year) : today;
  return daysBetween(from, end).length;
}

const roughly = (v: number) => (v < 1 ? formatFixed(Math.max(0.1, Math.round(v * 10) / 10), 1) : n(Math.round(v)));
const roughlyDec = (v: number) => formatFixed(Math.max(0.1, Math.round(v * 10) / 10), Math.round(v * 10) % 10 === 0 ? 0 : 1);
const faltan = (v: number, one: string, many: string) => `${v === 1 ? "Te falta" : "Te faltan"} ${dec(v)} ${v === 1 ? one : many}`;

/**
 * Ritmo necesario en lenguaje sencillo (detalle de la meta). null si ya está cumplida, el año
 * terminó o no aplica.
 * - Acumuladas del año: lo que falta repartido en las semanas que quedan («Te faltan 38 km:
 *   unos 3 km por semana»). Constancia: sesiones por semana, o al mes si sale menos de 1 por semana.
 *   En la última semana del año, solo lo que falta.
 * - Semanales o mensuales: lo que falta en el periodo en curso («Esta semana te faltan 2 sesiones»).
 * - Fuerza: lo que falta y, si quedan más de 31 días, cuánto al mes.
 * - Cuerpo: lo que falta y, si quedan más de 14 días, cuánto por semana (en peso, solo si sale
 *   1 kg por semana o menos: no se propone un ritmo mayor).
 * - Meta libre con pasos: los pasos que faltan (y la fecha límite si no ha pasado).
 */
export function requiredPace(g: Goal, p: GoalProgress, today: string): string | null {
  if (p.done) return null;
  const left = daysLeftInYear(g, today);
  if (!left) return null;

  if (g.kind === "free") {
    const steps = freeSteps(g);
    if (!steps) return null;
    const rest = steps - Math.min(steps, g.stepsDone ?? 0);
    if (rest <= 0) return null;
    const by = g.deadline && g.deadline >= today ? ` antes del ${formatKeyShort(g.deadline)}` : "";
    return `${faltan(rest, "paso", "pasos")}${by}.`;
  }
  if (g.kind === "nutrition") return null;

  if ((g.kind === "frequency" || g.kind === "distance") && g.period !== "year") {
    const cur = p.periods?.current;
    if (!cur) return null;
    const when = g.period === "month" ? "Este mes" : "Esta semana";
    const rest = Math.max(0, Math.round((g.target - (cur.value ?? 0)) * 10) / 10);
    if (rest <= 0) return `${when} ya la tienes cumplida.`;
    const what = g.kind === "distance" ? `${dec(rest)} km` : `${dec(rest)} ${rest === 1 ? "sesión" : "sesiones"}`;
    return `${when} te ${rest === 1 ? "falta" : "faltan"} ${what}.`;
  }

  if (g.kind === "frequency" || g.kind === "distance") {
    const rest = p.remaining ?? 0;
    if (rest <= 0) return null;
    const head = g.kind === "distance" ? `Te faltan ${dec(rest)} km` : faltan(rest, "sesión", "sesiones");
    if (left <= 7) return `${head} antes de fin de año.`;
    const perWeek = rest / (left / 7);
    if (g.kind === "distance") return `${head}: unos ${roughly(perWeek)} km por semana.`;
    if (perWeek >= 1) return `${head}: unas ${n(Math.round(perWeek))} por semana.`;
    return `${head}: unas ${n(Math.max(1, Math.round(rest / (left / 30.4))))} al mes.`;
  }

  if (p.current == null) {
    if (g.kind === "strength") return `Registra una serie de ${g.exerciseName ?? "este ejercicio"} para ver cuánto te falta.`;
    const m = g.measure ?? "weight";
    return `Registra tu ${m === "weight" ? "peso" : m === "waist" ? "cintura" : "medida de pliegues"} en Cuerpo para ver cuánto te falta.`;
  }
  const rest = p.remaining ?? 0;
  if (rest <= 0) return null;
  const head = `Te faltan ${dec(rest)} ${p.unit}`;
  if (g.kind === "strength") {
    if (left <= 31) return `${head}.`;
    return `${head}: unos ${roughlyDec(rest / (left / 30.4))} kg al mes.`;
  }
  if (left <= 14) return `${head}.`;
  const perWeek = rest / (left / 7);
  if ((g.measure ?? "weight") === "weight" && perWeek > 1) return `${head}.`;
  return `${head}: unos ${roughlyDec(perWeek)} ${p.unit} por semana.`;
}

export type GoalSeriesPoint = { key: string; label: string; title: string; value: number | null };

/** Serie para el gráfico del detalle de una meta. */
export type GoalSeries = {
  type: "line" | "bar";
  name: string;
  unit: string;
  decimals: number;
  /** Línea discontinua del objetivo (null si no aplica). */
  goal: number | null;
  points: GoalSeriesPoint[];
  /** Acumuladas del año: dónde habría que estar cada semana para llegar a fin de año. */
  expected: (number | null)[] | null;
};

/** Máximo de puntos diarios antes de agrupar por semanas (cuerpo y fuerza). */
const MAX_DAILY_POINTS = 40;

function weekly(points: { date: string; value: number }[], pick: "last" | "max"): GoalSeriesPoint[] {
  if (points.length <= MAX_DAILY_POINTS) {
    return points.map((x) => ({ key: x.date, label: formatKeyShort(x.date), title: formatKeyShort(x.date), value: x.value }));
  }
  const byWeek = new Map<string, number>();
  for (const x of points) {
    const w = startOfWeekKey(x.date);
    const prev = byWeek.get(w);
    byWeek.set(w, pick === "max" && prev != null ? Math.max(prev, x.value) : x.value);
  }
  return [...byWeek].map(([w, value]) => ({ key: w, label: formatKeyShort(w), title: `Semana del ${formatKeyShort(w)}`, value }));
}

/**
 * Evolución de una meta hasta hoy, para el gráfico del detalle. null en metas libres.
 * - Acumuladas del año (constancia o distancia): total acumulado al final de cada semana desde que
 *   cuenta la meta, con la línea del ritmo necesario (objetivo × parte del año transcurrida).
 * - Semanales o mensuales: el valor de cada periodo (barras, hasta las 26 últimas semanas),
 *   con el objetivo como línea. Nutrición: % de comidas cumplidas por periodo frente al objetivo de adherencia.
 * - Fuerza: la mejor marca de cada sesión del año (por semanas si hay más de 40).
 * - Cuerpo: la serie de la medida en el año (peso: media de 7 días; por semanas si hay más de 40).
 */
export function goalSeries(g: Goal, d: GoalData, today: string): GoalSeries | null {
  if (g.kind === "free") return null;
  const start = goalStartDay(g);
  const end = yearEnd(g.year);
  const last = today < end ? today : addDays(end, -1);
  const unit = goalUnit(g);

  if (g.period !== "year") {
    const list = goalProgress(g, d, today).periods?.list ?? [];
    const shown = g.period === "week" ? list.slice(-26) : list;
    return {
      type: "bar",
      name: g.kind === "nutrition" ? "Comidas cumplidas" : g.period === "month" ? "Este mes" : "Esta semana",
      unit,
      decimals: g.kind === "distance" ? 1 : 0,
      goal: g.kind === "nutrition" ? (d.nutrition?.adherenceTarget ?? null) : g.target,
      points: shown.map((x) => ({
        key: x.key,
        label: g.period === "month" ? formatKeyMonth(x.from).slice(0, 3) : formatKeyShort(x.from),
        title: x.label,
        value: x.value,
      })),
      expected: null,
    };
  }

  if (g.kind === "frequency" || g.kind === "distance") {
    const points: GoalSeriesPoint[] = [];
    const expected: number[] = [];
    for (let from = startOfWeekKey(start); from <= last; from = addDays(from, 7)) {
      const to = addDays(from, 7) < end ? addDays(from, 7) : end;
      const value = g.kind === "distance" ? distanceKm(g, d, start, to) : sessionCount(g, d, start, to);
      points.push({ key: from, label: formatKeyShort(from), title: `Semana del ${formatKeyShort(from)}`, value });
      const share = elapsedShare(g, addDays(to, -1));
      expected.push(Math.round(g.target * share * 10) / 10);
    }
    return { type: "line", name: "Acumulado", unit, decimals: g.kind === "distance" ? 1 : 0, goal: g.target, points, expected };
  }

  if (g.kind === "strength") {
    const days = [...new Set(d.sets.map((s) => s.day))].filter((day) => day >= yearStart(g.year) && day <= last).sort();
    const raw = days
      .map((day) => ({ date: day, value: strengthBest(g, d.sets, day, addDays(day, 1)) }))
      .filter((x): x is { date: string; value: number } => x.value != null);
    return { type: "line", name: "Mejor marca", unit, decimals: 1, goal: g.target, points: weekly(raw, "max"), expected: null };
  }

  const measure = g.measure ?? "weight";
  if (g.kind === "body") {
    const raw = bodySeries(measure, d.body).filter((x) => x.date >= yearStart(g.year) && x.date <= last);
    return { type: "line", name: MEASURE_LABEL[measure].label, unit, decimals: 1, goal: g.target, points: weekly(raw, "last"), expected: null };
  }
  return null;
}
