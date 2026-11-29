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

/** Marca manual: cumplida, no cumplida, comida libre, ayuno. */
export const MARKS = ["ok", "fast", "no", "free"] as const;
export type Mark = (typeof MARKS)[number];

export const MARK_LABEL: Record<Mark, string> = { ok: "✓ Cumplida", fast: "Ayuno", no: "✗ No", free: "Libre" };

export type Macros = { kcal: number; protein: number; carbs: number; fat: number };
export type Goals = Macros;

/** Objetivo de una toma en el plan (con mínimo de proteína). */
export type MealPlanTarget = Macros & { proteinMin: number };
export type MealPlan = Partial<Record<Meal, MealPlanTarget>>;
export type MealTarget = MealPlanTarget & { /** true si sale del reparto 20/40/40. */ auto: boolean };

export type EntryLike = Macros & { meal: EntryMeal };
export type DayData = { entries: EntryLike[]; marks: Partial<Record<Meal, Mark>> };

/** Estado de una toma: `comp` = no cumplía sola pero el día la compensa. */
export type MealStatus = Mark | "comp";
export type DayStatus = "ok" | "no" | "free" | "open";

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

/** Límites de una toma: cumple entre el 70 % y el 115 % de las kcal y con la proteína mínima. */
export const MEAL_KCAL_MIN = 0.7;
export const MEAL_KCAL_MAX = 1.15;

export function evaluateMeal(entries: Macros[], target: MealTarget, mark?: Mark | null): MealEval {
  const totals = sumMacros(entries);
  let auto: MealEval["auto"] = null;
  let why = "";
  if (entries.length) {
    if (totals.kcal > target.kcal * MEAL_KCAL_MAX) {
      auto = "no";
      why = `Te pasaste ${fmt(totals.kcal - target.kcal)} kcal`;
    } else if (totals.protein < target.proteinMin) {
      auto = "no";
      why = `Falta proteína: ${fmt(totals.protein)} g de ${target.proteinMin} g mínimo`;
    } else if (totals.kcal < target.kcal * MEAL_KCAL_MIN) {
      auto = "no";
      why = `Te quedaste corto: ${fmt(totals.kcal)} de ${target.kcal} kcal`;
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

export const DAY_KCAL_MIN = 0.8;
export const DAY_KCAL_MAX = 1.1;
export const DAY_PROTEIN_MIN = 0.85;

export function evaluateDay(day: DayData, goals: Goals, plan?: MealPlan | null): DayEval {
  const totals = sumMacros(day.entries);
  const meals = Object.fromEntries(
    MEALS.map((m) => [
      m,
      evaluateMeal(
        day.entries.filter((e) => e.meal === m),
        mealTarget(m, goals, plan),
        day.marks[m],
      ),
    ]),
  ) as Record<Meal, MealEval>;
  const list = MEALS.map((m) => meals[m]);
  const complete = list.every((x) => x.mark || x.count);
  const free = list.some((x) => x.mark === "free");
  const fast = list.some((x) => x.mark === "fast");

  let status: DayStatus | null = null;
  let why = "";
  if (!complete) status = totals.kcal || list.some((x) => x.mark) ? "open" : null;
  else if (free) {
    status = "free";
    why = "Incluye una comida libre";
  } else if (totals.kcal > goals.kcal * DAY_KCAL_MAX) {
    status = "no";
    why = `+${fmt(totals.kcal - goals.kcal)} kcal sobre el objetivo diario`;
  } else if (!fast && totals.kcal < goals.kcal * DAY_KCAL_MIN) {
    status = "no";
    why = `${fmt(goals.kcal - totals.kcal)} kcal por debajo del objetivo diario`;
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

export type AdherenceStats = { ok: number; no: number; free: number; total: number; done: number; pct: number | null };

/** Cumplidas = ok + ayuno + compensadas + libres hasta `freePerWeek` × semanas. */
export function adherenceStats(days: DayEval[], freePerWeek: number, weeks: number): AdherenceStats {
  let ok = 0;
  let no = 0;
  let free = 0;
  for (const d of days) {
    for (const m of MEALS) {
      const s = d.meals[m].status;
      if (mealCounts(s)) ok++;
      else if (s === "no") no++;
      else if (s === "free") free++;
    }
  }
  const total = ok + no + free;
  const done = ok + Math.min(free, Math.round(freePerWeek * weeks));
  return { ok, no, free, total, done, pct: total ? Math.round((done / total) * 100) : null };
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
  free: number;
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
  freePerWeek: number;
};

const EMPTY_DAY: DayData = { entries: [], marks: {} };

/** Resumen de un periodo (periodSum). */
export function periodSummary({ from, to, today, data, goals, plan, freePerWeek }: PeriodInput): PeriodSummary {
  const days = daysBetween(from, to).filter((k) => k <= today);
  const per: Record<string, DayEval> = {};
  let n = 0, ok = 0, no = 0, free = 0, open = 0, balance = 0, balanceDays = 0;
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
    else if (de.status === "no") no++;
    else free++;
  }
  // Como en v1, el cumplimiento cuenta todos los días con datos dentro del rango.
  const withData = Object.keys(data).filter((k) => k >= from && k < to);
  const adh = adherenceStats(
    withData.map((k) => per[k] ?? evaluateDay(data[k]!, goals, plan)),
    freePerWeek,
    Math.max(1, Math.round(days.length / 7)),
  );
  return {
    days,
    per,
    n,
    ok,
    no,
    free,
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

export type BarTone = "ok" | "no" | "free" | "none";
export type KcalBar = { key: string; label: string; kcal: number; tone: BarTone };

const WEEK_LETTERS = "LMXJVSD";

/** Barras de kcal por día (semana o mes). */
export function dailyBars(s: PeriodSummary, kind: "week" | "month"): KcalBar[] {
  return s.days.map((k) => {
    const de = s.per[k]!;
    const tone: BarTone = de.status === "ok" || de.status === "no" || de.status === "free" ? de.status : "none";
    return {
      key: k,
      label: kind === "week" ? WEEK_LETTERS[weekdayIndex(k)]! : String(Number(k.slice(8))),
      kcal: Math.round(de.totals.kcal),
      tone,
    };
  });
}

/** Barras del año: media mensual de kcal (fuera si supera el 110 % del objetivo). */
export function yearBars(input: Omit<PeriodInput, "from" | "to">, year: number): KcalBar[] {
  return "EFMAMJJASOND".split("").map((label, i) => {
    const from = `${year}-${String(i + 1).padStart(2, "0")}-01`;
    const s = periodSummary({ ...input, from, to: startOfMonthKey(from, 1) });
    const kcal = s.avg ? Math.round(s.avg.kcal) : 0;
    const tone: BarTone = !s.avg ? "none" : s.avg.kcal > input.goals.kcal * DAY_KCAL_MAX ? "no" : "ok";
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
  /** true si la media resultante baja del 80 % del objetivo: «compensa poco a poco». */
  warn: boolean;
};

/** Solo para la semana actual. null si no queda ningún día o aún no hay días cerrados. */
export function weekRemaining(s: PeriodSummary, today: string, goals: Goals): WeekRemaining | null {
  const t = s.per[today];
  const todayDone = !!t && (t.status === "ok" || t.status === "no" || t.status === "free");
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
    warn: left / days < goals.kcal * DAY_KCAL_MIN,
  };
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
