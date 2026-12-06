/**
 * Lógica de nutrición y adherencia portada de legacy/pulso-v1.html (docs/05, «Nutrición y adherencia»).
 * Funciones puras: reciben datos y devuelven resultados, sin base de datos ni navegador.
 * Los días son textos "yyyy-MM-dd" (semana de lunes a domingo, hora de Madrid).
 */
import {
  addDays,
  daysBetween,
  formatKeyMonth,
  formatKeyShort,
  startOfMonthKey,
  startOfWeekKey,
  weekdayIndex,
} from "./dates";
import { formatFixed } from "./training";

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

/** Tomas que cuentan para la adherencia (en v1: Desayuno, Comida, Cena). */
export const MEALS = ["breakfast", "lunch", "dinner"] as const;
export type Meal = (typeof MEALS)[number];
/** `snack` solo existe en datos antiguos: suma en el día pero no se evalúa. */
export type EntryMeal = Meal | "snack";

export const MEAL_LABEL: Record<EntryMeal, string> = {
  breakfast: "Desayuno",
  lunch: "Comida",
  dinner: "Cena",
  snack: "Merienda",
};

/**
 * Marca manual: cumplida, ayuno, no cumplida. La marca «Libre» (`free`) se eliminó en la tanda 5:
 * las guardadas en días pasados se leen como «sin marca» (`toMark`) y se aplica el cálculo automático.
 */
export const MARKS = ["ok", "fast", "no"] as const;
export type Mark = (typeof MARKS)[number];

export const MARK_LABEL: Record<Mark, string> = { ok: "✓ Cumplida", fast: "Ayuno", no: "✗ No" };

/** Marca guardada → marca válida. Lo que no sea ok/fast/no (p. ej. la antigua `free`) cuenta como sin marca. */
export function toMark(v: unknown): Mark | null {
  return typeof v === "string" && (MARKS as readonly string[]).includes(v) ? (v as Mark) : null;
}

export type Macros = { kcal: number; protein: number; carbs: number; fat: number };

/** Tipo de objetivo (migración 0011). Cambia los márgenes de cumplimiento de cada toma y del día. */
export const GOAL_TYPES = ["deficit", "maintenance", "surplus"] as const;
export type GoalType = (typeof GOAL_TYPES)[number];
export const DEFAULT_GOAL_TYPE: GoalType = "maintenance";

export const GOAL_TYPE_LABEL: Record<GoalType, string> = {
  deficit: "Déficit",
  maintenance: "Mantenimiento",
  surplus: "Superávit",
};

export function isGoalType(v: unknown): v is GoalType {
  return typeof v === "string" && (GOAL_TYPES as readonly string[]).includes(v);
}

/** Objetivo diario. Sin `goalType` se evalúa como mantenimiento (comportamiento de v1). */
export type Goals = Macros & { goalType?: GoalType };

/** Objetivo de una toma en el plan (con mínimo de proteína). */
export type MealPlanTarget = Macros & { proteinMin: number };
export type MealPlan = Partial<Record<Meal, MealPlanTarget>>;
export type MealTarget = MealPlanTarget & { /** true si sale del reparto 20/40/40. */ auto: boolean };

export type EntryLike = Macros & { meal: EntryMeal };
export type DayData = { entries: EntryLike[]; marks: Partial<Record<Meal, Mark>> };

/** Estado de una toma: `comp` = no cumplía sola pero el día la compensa. */
export type MealStatus = Mark | "comp";
export type DayStatus = "ok" | "no" | "open";

export type MealEval = {
  mark: Mark | null;
  auto: "ok" | "no" | null;
  status: MealStatus | null;
  why: string;
  totals: Macros;
  count: number;
  target: MealTarget;
};

export type DayEval = {
  status: DayStatus | null;
  why: string;
  totals: Macros;
  complete: boolean;
  meals: Record<Meal, MealEval>;
};

const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
const fmt = (n: number) => formatFixed(n);

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, carbs: a.carbs + e.carbs, fat: a.fat + e.fat }),
    { ...ZERO },
  );
}

// ─────────────────────────────────────────────
// Objetivo de cada toma (mealTarget)
// ─────────────────────────────────────────────

/** Reparto del objetivo diario cuando no hay plan: 20 % desayuno · 40 % comida · 40 % cena. */
export const MEAL_SHARE: Record<Meal, number> = { breakfast: 0.2, lunch: 0.4, dinner: 0.4 };
/** Mínimo de proteína del reparto automático: 70 % de la proteína de la toma. */
export const PROTEIN_MIN_SHARE = 0.7;

/** Objetivo de una toma repartiendo el objetivo diario (botón «Repartir mi objetivo 20/40/40»). */
export function splitGoal(meal: Meal, goals: Goals): MealPlanTarget {
  const sh = MEAL_SHARE[meal];
  return {
    kcal: Math.round(goals.kcal * sh),
    protein: Math.round(goals.protein * sh),
    carbs: Math.round(goals.carbs * sh),
    fat: Math.round(goals.fat * sh),
    proteinMin: Math.round(goals.protein * sh * PROTEIN_MIN_SHARE),
  };
}

/** Objetivo de la toma: el del plan activo si tiene kcal; si no, el reparto automático. */
export function mealTarget(meal: Meal, goals: Goals, plan?: MealPlan | null): MealTarget {
  const p = plan?.[meal];
  if (p && p.kcal) return { ...p, auto: false };
  return { ...splitGoal(meal, goals), auto: true };
}

// ─────────────────────────────────────────────
// Evaluación de una toma (mealRaw)
// ─────────────────────────────────────────────

/** Límites de una toma en mantenimiento: cumple entre el 70 % y el 115 % de las kcal y con la proteína mínima. */
export const MEAL_KCAL_MIN = 0.7;
export const MEAL_KCAL_MAX = 1.15;

/** Márgenes de kcal (fracción del objetivo) dentro de los que se cumple. */
export type KcalRange = { min: number; max: number };

/**
 * Márgenes por tipo de objetivo:
 * - Mantenimiento: toma 70–115 %, día 80–110 %.
 * - Déficit: no pasar del objetivo (+5 %); comer menos cumple hasta el 60 % de la toma o el 75 % del día.
 * - Superávit: llegar al objetivo (−5 %) sin pasar del 120 %.
 */
export const KCAL_RANGES: Record<GoalType, { meal: KcalRange; day: KcalRange }> = {
  maintenance: { meal: { min: MEAL_KCAL_MIN, max: MEAL_KCAL_MAX }, day: { min: 0.8, max: 1.1 } },
  deficit: { meal: { min: 0.6, max: 1.05 }, day: { min: 0.75, max: 1.05 } },
  surplus: { meal: { min: 0.95, max: 1.2 }, day: { min: 0.95, max: 1.2 } },
};

/** Motivo cuando, en déficit, se come demasiado poco. */
export const DEFICIT_TOO_LOW = "Demasiado por debajo del objetivo: comer muy poco frena la recuperación";

export function goalTypeOf(goals: Pick<Goals, "goalType">): GoalType {
  return goals.goalType ?? DEFAULT_GOAL_TYPE;
}

/** Explicación de la regla en lenguaje sencillo (para «Ver plan»). */
export function goalRuleText(type: GoalType): { meal: string; day: string } {
  switch (type) {
    case "deficit":
      return {
        meal: "Cada toma cumple si no pasas de su objetivo (margen del 5 %) y llegas a la proteína mínima. Comer menos también cumple, pero solo hasta el 60 % de la toma: por debajo, no cumple.",
        day: "El día cumple si no pasas del objetivo diario (margen del 5 %) y llegas a la proteína. Comer menos cumple hasta el 75 % del objetivo; por debajo no cumple, porque comer muy poco frena la recuperación.",
      };
    case "surplus":
      return {
        meal: "Cada toma cumple si llegas a su objetivo (margen del 5 %) sin pasar del 120 % y con la proteína mínima. Quedarse corto no cumple.",
        day: "El día cumple si llegas al objetivo diario (margen del 5 %) sin pasar del 120 % y con la proteína. Quedarse corto no cumple.",
      };
    default:
      return {
        meal: "Cada toma cumple si está entre el 70 % y el 115 % de su objetivo y llegas a la proteína mínima.",
        day: "El día cumple si está entre el 80 % y el 110 % del objetivo diario y llegas a la proteína.",
      };
  }
}

export function evaluateMeal(
  entries: Macros[],
  target: MealTarget,
  mark?: Mark | null,
  goalType: GoalType = DEFAULT_GOAL_TYPE,
): MealEval {
  const totals = sumMacros(entries);
  const range = KCAL_RANGES[goalType].meal;
  let auto: MealEval["auto"] = null;
  let why = "";
  if (entries.length) {
    if (totals.kcal > target.kcal * range.max) {
      auto = "no";
      why = `Te pasaste ${fmt(totals.kcal - target.kcal)} kcal`;
    } else if (totals.protein < target.proteinMin) {
      auto = "no";
      why = `Falta proteína: ${fmt(totals.protein)} g de ${target.proteinMin} g mínimo`;
    } else if (totals.kcal < target.kcal * range.min) {
      auto = "no";
      why = goalType === "deficit" ? DEFICIT_TOO_LOW : `Te quedaste corto: ${fmt(totals.kcal)} de ${target.kcal} kcal`;
    } else {
      auto = "ok";
      why = "Dentro del objetivo";
    }
  }
  const m = mark ?? null;
  return { mark: m, auto, status: m ?? auto, why, totals, count: entries.length, target };
}

// ─────────────────────────────────────────────
// Evaluación del día con compensación (dayEval + mealEval)
// ─────────────────────────────────────────────

/** Límites del día en mantenimiento (ver `KCAL_RANGES` para los demás tipos). */
export const DAY_KCAL_MIN = 0.8;
export const DAY_KCAL_MAX = 1.1;
export const DAY_PROTEIN_MIN = 0.85;

export function evaluateDay(day: DayData, goals: Goals, plan?: MealPlan | null): DayEval {
  const totals = sumMacros(day.entries);
  const goalType = goalTypeOf(goals);
  const range = KCAL_RANGES[goalType].day;
  const meals = Object.fromEntries(
    MEALS.map((m) => [
      m,
      evaluateMeal(
        day.entries.filter((e) => e.meal === m),
        mealTarget(m, goals, plan),
        toMark(day.marks[m]),
        goalType,
      ),
    ]),
  ) as Record<Meal, MealEval>;
  const list = MEALS.map((m) => meals[m]);
  const complete = list.every((x) => x.mark || x.count);
  const fast = list.some((x) => x.mark === "fast");

  let status: DayStatus | null = null;
  let why = "";
  if (!complete) status = totals.kcal || list.some((x) => x.mark) ? "open" : null;
  else if (totals.kcal > goals.kcal * range.max) {
    status = "no";
    why = `+${fmt(totals.kcal - goals.kcal)} kcal sobre el objetivo diario`;
  } else if (!fast && totals.kcal < goals.kcal * range.min) {
    status = "no";
    why =
      goalType === "deficit"
        ? `${DEFICIT_TOO_LOW} (${fmt(totals.kcal)} de ${fmt(goals.kcal)} kcal)`
        : `${fmt(goals.kcal - totals.kcal)} kcal por debajo del objetivo diario`;
  } else if (totals.protein < goals.protein * DAY_PROTEIN_MIN) {
    status = "no";
    why = `Proteína del día: ${fmt(totals.protein)} de ${goals.protein} g`;
  } else {
    status = "ok";
    why = `${fmt(totals.kcal)} de ${fmt(goals.kcal)} kcal · proteína ${fmt(totals.protein)} g`;
  }

  // Compensación: si el día cumple, las tomas que no cumplían solas (sin marca) cuentan como cumplidas.
  if (status === "ok") {
    for (const m of MEALS) {
      const r = meals[m];
      if (!r.mark && r.auto === "no") meals[m] = { ...r, status: "comp", why: `${r.why}, compensado en el día` };
    }
  }
  return { status, why, totals, complete, meals };
}

/** true si la toma cuenta como cumplida (cumple, compensada o ayuno). */
export function mealCounts(status: MealStatus | null): boolean {
  return status === "ok" || status === "fast" || status === "comp";
}

// ─────────────────────────────────────────────
// Cumplimiento de un periodo (adhStats)
// ─────────────────────────────────────────────

export type AdherenceStats = { ok: number; no: number; total: number; done: number; pct: number | null };

/** Cumplidas = ok + ayuno + compensadas (tanda 5: sin comidas libres por semana). */
export function adherenceStats(days: DayEval[]): AdherenceStats {
  let ok = 0;
  let no = 0;
  for (const d of days) {
    for (const m of MEALS) {
      const s = d.meals[m].status;
      if (mealCounts(s)) ok++;
      else if (s === "no") no++;
    }
  }
  const total = ok + no;
  return { ok, no, total, done: ok, pct: total ? Math.round((ok / total) * 100) : null };
}

// ─────────────────────────────────────────────
// Periodos: semana, mes y año
// ─────────────────────────────────────────────

export type PeriodKind = "week" | "month" | "year";
export type PeriodRange = { kind: PeriodKind; from: string; to: string; label: string; current: boolean };

/** Rango del periodo (`to` excluido). `offset` 0 = actual, -1 = anterior… */
export function periodRange(kind: PeriodKind, offset: number, today: string): PeriodRange {
  const off = Math.min(0, Math.trunc(offset) || 0);
  if (kind === "week") {
    const from = addDays(startOfWeekKey(today), 7 * off);
    const to = addDays(from, 7);
    const label =
      off === 0 ? "Esta semana" : off === -1 ? "Semana pasada" : `${formatKeyShort(from)} – ${formatKeyShort(addDays(to, -1))}`;
    return { kind, from, to, label, current: off === 0 };
  }
  if (kind === "month") {
    const from = startOfMonthKey(today, off);
    return { kind, from, to: startOfMonthKey(from, 1), label: formatKeyMonth(from), current: off === 0 };
  }
  const year = Number(today.slice(0, 4)) + off;
  return { kind, from: `${year}-01-01`, to: `${year + 1}-01-01`, label: String(year), current: off === 0 };
}

export type PeriodSummary = {
  /** Días del periodo hasta hoy (incluido). */
  days: string[];
  per: Record<string, DayEval>;
  /** Días con kcal registradas. */
  n: number;
  ok: number;
  no: number;
  open: number;
  /** Balance de kcal (días completos) y número de días que entran en el balance. */
  balance: number;
  balanceDays: number;
  dayPct: number | null;
  avg: Macros | null;
  meals: AdherenceStats;
};

export type PeriodInput = {
  from: string;
  to: string;
  today: string;
  data: Record<string, DayData>;
  goals: Goals;
  plan?: MealPlan | null;
};

const EMPTY_DAY: DayData = { entries: [], marks: {} };

/** Resumen de un periodo (periodSum). */
export function periodSummary({ from, to, today, data, goals, plan }: PeriodInput): PeriodSummary {
  const days = daysBetween(from, to).filter((k) => k <= today);
  const per: Record<string, DayEval> = {};
  let n = 0, ok = 0, no = 0, open = 0, balance = 0, balanceDays = 0;
  const sum = { ...ZERO };
  for (const k of days) {
    const de = (per[k] = evaluateDay(data[k] ?? EMPTY_DAY, goals, plan));
    if (!de.status) continue;
    if (de.totals.kcal) {
      n++;
      sum.kcal += de.totals.kcal;
      sum.protein += de.totals.protein;
      sum.carbs += de.totals.carbs;
      sum.fat += de.totals.fat;
    }
    if (de.status === "open") {
      open++;
      continue;
    }
    balance += de.totals.kcal - goals.kcal;
    balanceDays++;
    if (de.status === "ok") ok++;
    else no++;
  }
  // Como en v1, el cumplimiento cuenta todos los días con datos dentro del rango.
  const withData = Object.keys(data).filter((k) => k >= from && k < to);
  const adh = adherenceStats(withData.map((k) => per[k] ?? evaluateDay(data[k]!, goals, plan)));
  return {
    days,
    per,
    n,
    ok,
    no,
    open,
    balance,
    balanceDays,
    dayPct: ok + no ? Math.round((ok / (ok + no)) * 100) : null,
    avg: n ? { kcal: sum.kcal / n, protein: sum.protein / n, carbs: sum.carbs / n, fat: sum.fat / n } : null,
    meals: adh,
  };
}

/** true si el balance de kcal del periodo se considera alto (más del 10 % del objetivo por día). */
export function balanceTooHigh(s: PeriodSummary, goals: Goals): boolean {
  return s.balance > goals.kcal * 0.1 * Math.max(1, s.balanceDays);
}

// ─────────────────────────────────────────────
// Gráfico de kcal
// ─────────────────────────────────────────────

export type BarTone = "ok" | "no" | "none";
export type KcalBar = { key: string; label: string; kcal: number; tone: BarTone };

const WEEK_LETTERS = "LMXJVSD";

/** Barras de kcal por día (semana o mes). */
export function dailyBars(s: PeriodSummary, kind: "week" | "month"): KcalBar[] {
  return s.days.map((k) => {
    const de = s.per[k]!;
    const tone: BarTone = de.status === "ok" || de.status === "no" ? de.status : "none";
    return {
      key: k,
      label: kind === "week" ? WEEK_LETTERS[weekdayIndex(k)]! : String(Number(k.slice(8))),
      kcal: Math.round(de.totals.kcal),
      tone,
    };
  });
}

/** Barras del año: media mensual de kcal (fuera si supera el máximo del día según el tipo de objetivo). */
export function yearBars(input: Omit<PeriodInput, "from" | "to">, year: number): KcalBar[] {
  return "EFMAMJJASOND".split("").map((label, i) => {
    const from = `${year}-${String(i + 1).padStart(2, "0")}-01`;
    const s = periodSummary({ ...input, from, to: startOfMonthKey(from, 1) });
    const kcal = s.avg ? Math.round(s.avg.kcal) : 0;
    const tone: BarTone = !s.avg ? "none" : s.avg.kcal > input.goals.kcal * KCAL_RANGES[goalTypeOf(input.goals)].day.max ? "no" : "ok";
    return { key: from, label, kcal, tone };
  });
}

// ─────────────────────────────────────────────
// Kcal restantes para cerrar la semana en objetivo
// ─────────────────────────────────────────────

export type WeekRemaining = {
  /** kcal que quedan (nunca negativas). */
  left: number;
  /** Días que faltan (hoy incluido si aún no está completo). */
  days: number;
  perDay: number;
  todayIncluded: boolean;
  /** true si la media resultante baja del mínimo diario (80 % en mantenimiento): «compensa poco a poco». */
  warn: boolean;
};

/** Solo para la semana actual. null si no queda ningún día o aún no hay días cerrados. */
export function weekRemaining(s: PeriodSummary, today: string, goals: Goals): WeekRemaining | null {
  const t = s.per[today];
  const todayDone = !!t && (t.status === "ok" || t.status === "no");
  const days = 7 - s.days.length + (todayDone ? 0 : 1);
  const past = s.days.filter((k) => (k < today || todayDone) && s.per[k]!.status && s.per[k]!.status !== "open");
  if (days <= 0 || !past.length) return null;
  const left =
    goals.kcal * (past.length + days) -
    past.reduce((a, k) => a + s.per[k]!.totals.kcal, 0) -
    (!todayDone && t ? t.totals.kcal : 0);
  return {
    left: Math.max(0, left),
    days,
    perDay: Math.max(0, left) / days,
    todayIncluded: !todayDone,
    warn: left / days < goals.kcal * KCAL_RANGES[goalTypeOf(goals)].day.min,
  };
}

// ─────────────────────────────────────────────
// Rango aceptable y objetivo ajustado (tanda 6)
// ─────────────────────────────────────────────

/** Rango de kcal (absoluto) con el que cumple el día o una toma según el tipo de objetivo. */
export function kcalBand(targetKcal: number, goalType: GoalType, scope: "day" | "meal"): { min: number; max: number } {
  const r = KCAL_RANGES[goalType][scope];
  return { min: Math.round(targetKcal * r.min), max: Math.round(targetKcal * r.max) };
}

/** Mínimo seguro del objetivo ajustado: 75 % del objetivo en déficit y 80 % en los demás tipos. */
export const ADJUSTED_SAFE_MIN: Record<GoalType, number> = { deficit: 0.75, maintenance: 0.8, surplus: 0.8 };

export type AdjustedPeriod = {
  kind: "week" | "month";
  /** kcal al día que harían falta (sin límites) para cerrar el periodo en el objetivo. */
  perDay: number;
  /** Días que faltan, hoy incluido. */
  daysLeft: number;
  /** Días pasados completos que cuentan en el presupuesto. */
  closedDays: number;
  /** Diferencia acumulada (objetivo − comido) de esos días: positiva si sobra, negativa si te pasaste. */
  balance: number;
};

export type AdjustedTarget = {
  /** Objetivo de hoy, ya dentro de los límites. */
  kcal: number;
  /** Objetivo fijo. */
  fixed: number;
  week: AdjustedPeriod;
  month: AdjustedPeriod;
  /** Periodo que manda (el más restrictivo) o null si no hay nada que compensar. */
  binding: "week" | "month" | null;
  min: number;
  max: number;
  /** Aviso si no se puede compensar dentro de los límites. */
  warning: string | null;
};

function adjustedPeriod(
  kind: "week" | "month",
  today: string,
  data: Record<string, DayData>,
  goals: Goals,
  plan?: MealPlan | null,
): AdjustedPeriod {
  const from = kind === "week" ? startOfWeekKey(today) : startOfMonthKey(today);
  const to = kind === "week" ? addDays(from, 7) : startOfMonthKey(today, 1);
  let balance = 0;
  let closedDays = 0;
  for (const k of daysBetween(from, today)) {
    const d = data[k];
    if (!d) continue;
    const ev = evaluateDay(d, goals, plan);
    // Solo los días completos: los incompletos o sin registros se toman como «en objetivo».
    if (ev.status !== "ok" && ev.status !== "no") continue;
    closedDays++;
    balance += goals.kcal - ev.totals.kcal;
  }
  const daysLeft = daysBetween(today, to).length;
  return { kind, perDay: goals.kcal + balance / Math.max(1, daysLeft), daysLeft, closedDays, balance };
}

/**
 * Objetivo de hoy para compensar lo comido en la semana y en el mes (tanda 6, docs/05):
 * - Para cada periodo: (presupuesto que queda) ÷ (días que faltan, hoy incluido). El presupuesto
 *   cuenta solo los días pasados completos; los demás se toman como «en objetivo».
 * - Se usa el más restrictivo (el menor) de los dos.
 * - Nunca por debajo del mínimo seguro (75 % en déficit, 80 % en los demás) ni por encima del
 *   máximo del día del tipo de objetivo. Si hace falta salir de esos límites, se avisa.
 * Es solo una guía: el cumplimiento se sigue evaluando con el objetivo fijo.
 */
export function adjustedTarget({
  today,
  data,
  goals,
  plan,
}: {
  today: string;
  data: Record<string, DayData>;
  goals: Goals;
  plan?: MealPlan | null;
}): AdjustedTarget {
  const type = goalTypeOf(goals);
  const week = adjustedPeriod("week", today, data, goals, plan);
  const month = adjustedPeriod("month", today, data, goals, plan);
  const min = Math.round(goals.kcal * ADJUSTED_SAFE_MIN[type]);
  const max = Math.round(goals.kcal * KCAL_RANGES[type].day.max);
  const raw = Math.min(week.perDay, month.perDay);
  const binding = Math.round(raw) === Math.round(goals.kcal) ? null : week.perDay <= month.perDay ? "week" : "month";
  let warning: string | null = null;
  const low = (p: AdjustedPeriod) => p.perDay < min;
  const high = (p: AdjustedPeriod) => p.perDay > max;
  if (low(week)) warning = "Esta semana no llegas al objetivo sin bajar del mínimo; repártelo en la siguiente.";
  else if (low(month)) warning = "Este mes no llegas al objetivo sin bajar del mínimo; repártelo en el siguiente.";
  else if (binding === "week" && high(week))
    warning = "Esta semana no recuperas lo que falta sin pasar del máximo del día; repártelo en la siguiente.";
  else if (binding === "month" && high(month))
    warning = "Este mes no recuperas lo que falta sin pasar del máximo del día; repártelo en el siguiente.";
  return { kcal: Math.round(Math.min(max, Math.max(min, raw))), fixed: goals.kcal, week, month, binding, min, max, warning };
}

/**
 * Reparte lo que queda del objetivo ajustado entre las tomas que faltan (sin alimentos ni marca),
 * en la misma proporción que sus objetivos del plan (o el 20/40/40).
 */
export function adjustedMeals(adjusted: Pick<AdjustedTarget, "kcal">, day: DayEval): { left: number; meals: Partial<Record<Meal, number>> } {
  const left = Math.max(0, adjusted.kcal - day.totals.kcal);
  const pending = MEALS.filter((m) => !day.meals[m].mark && !day.meals[m].count);
  const total = pending.reduce((a, m) => a + day.meals[m].target.kcal, 0);
  const meals: Partial<Record<Meal, number>> = {};
  for (const m of pending) meals[m] = Math.round(total ? (left * day.meals[m].target.kcal) / total : left / pending.length);
  return { left: Math.round(left), meals };
}

/** Explicación del objetivo ajustado para «Ver plan». */
export function adjustedRuleText(type: GoalType): string {
  const pct = Math.round(ADJUSTED_SAFE_MIN[type] * 100);
  const maxPct = Math.round(KCAL_RANGES[type].day.max * 100);
  return `El objetivo de hoy mira lo que has comido esta semana y este mes. Si te has pasado, baja un poco; si te has quedado corto, sube. Se reparte lo que queda del presupuesto entre los días que faltan (hoy incluido) y se usa el más estricto de los dos. Nunca baja del ${pct} % de tu objetivo ni sube del ${maxPct} %. Los días sin completar no cuentan. Es solo una guía: el cumplimiento se sigue midiendo con el objetivo fijo.`;
}

// ─────────────────────────────────────────────
// Alimentos
// ─────────────────────────────────────────────

/** Valores de un alimento por 100 g. */
export type FoodPer100 = Macros;

/** Valores para `grams` gramos (kcal enteras y macros con un decimal, como en v1). */
export function macrosForGrams(food: FoodPer100, grams: number): Macros {
  const r = grams / 100;
  return {
    kcal: Math.round(food.kcal * r),
    protein: round1(food.protein * r),
    carbs: round1(food.carbs * r),
    fat: round1(food.fat * r),
  };
}

/** Pasa valores dados para `base` g (100 si vienen de la etiqueta) a valores por 100 g. */
export function per100FromBase(values: Macros, base: number): FoodPer100 {
  const k = 100 / (base || 100);
  return {
    kcal: round(values.kcal * k, 1),
    protein: round(values.protein * k, 2),
    carbs: round(values.carbs * k, 2),
    fat: round(values.fat * k, 2),
  };
}

/** Valores por 100 g deducidos de un registro con gramos (para editar un registro sin alimento). */
export function per100FromEntry(e: Macros & { grams: number }): FoodPer100 | null {
  if (!e.grams) return null;
  const k = 100 / e.grams;
  return { kcal: e.kcal * k, protein: e.protein * k, carbs: e.carbs * k, fat: e.fat * k };
}

/** Busca por nombre sin distinguir mayúsculas ni tildes. */
export function normalizeName(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function round(n: number, d: number): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
function round1(n: number): number {
  return round(n, 1);
}

// ─────────────────────────────────────────────
// Categorías de alimentos (filtro del buscador, migración 0010)
// ─────────────────────────────────────────────

export const FOOD_CATEGORIES = ["protein", "carbs_legumes", "vegetables", "fruits", "dairy", "fats", "other"] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export const FOOD_CATEGORY_LABEL: Record<FoodCategory, string> = {
  protein: "Proteínas",
  carbs_legumes: "Carbohidratos y legumbres",
  vegetables: "Vegetales",
  fruits: "Frutas",
  dairy: "Lácteos",
  fats: "Grasas",
  other: "Otros",
};

export function isFoodCategory(v: unknown): v is FoodCategory {
  return typeof v === "string" && (FOOD_CATEGORIES as readonly string[]).includes(v);
}

/** Filtra por texto (sin tildes ni mayúsculas) y, si se indica, por categoría. */
export function filterFoods<F extends { name: string; category: FoodCategory }>(
  foods: F[],
  query: string,
  category: FoodCategory | null,
): F[] {
  const q = normalizeName(query);
  return foods.filter((f) => (!category || f.category === category) && normalizeName(f.name).includes(q));
}

// ─────────────────────────────────────────────
// Open Food Facts (tanda 4, escáner de código de barras)
// ─────────────────────────────────────────────

/**
 * Valores por 100 g de una respuesta de Open Food Facts (API v2). Usa las kcal; si solo hay
 * kJ, las convierte (1 kcal = 4,184 kJ). null si no hay producto o le faltan las calorías.
 */
export function parseOffProduct(
  json: unknown,
): { name: string; kcal: number; protein: number; carbs: number; fat: number; portion: number | null } | null {
  if (!json || typeof json !== "object") return null;
  const product = (json as { product?: unknown }).product;
  if (!product || typeof product !== "object") return null;
  const p = product as Record<string, unknown>;
  const n = (p.nutriments && typeof p.nutriments === "object" ? p.nutriments : {}) as Record<string, unknown>;
  const val = (k: string) => {
    const v = typeof n[k] === "string" ? Number((n[k] as string).replace(",", ".")) : n[k];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
  };
  const kj = val("energy-kj_100g") ?? val("energy_100g");
  const kcal = val("energy-kcal_100g") ?? (kj != null ? kj / 4.184 : null);
  if (kcal == null || kcal > 950) return null;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const base = str(p.product_name_es) || str(p.product_name);
  const brand = str(p.brands).split(",")[0]?.trim() ?? "";
  const name = (base ? (brand && !base.toLowerCase().includes(brand.toLowerCase()) ? `${base} (${brand})` : base) : brand || "Producto escaneado").slice(0, 80);
  const serving = typeof p.serving_quantity === "number" ? p.serving_quantity : Number(p.serving_quantity);
  const r1 = (v: number | null) => Math.round((v ?? 0) * 10) / 10;
  return {
    name,
    kcal: Math.round(kcal),
    protein: r1(val("proteins_100g")),
    carbs: r1(val("carbohydrates_100g")),
    fat: r1(val("fat_100g")),
    portion: Number.isFinite(serving) && serving > 0 && serving <= 5000 ? Math.round(serving) : null,
  };
}
