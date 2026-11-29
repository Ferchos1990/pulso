/**
 * Resumen semanal (tanda 4): la semana anterior en frases sencillas y dos relaciones de las
 * últimas semanas (peso frente a cumplimiento del plan, kcal consumidas frente a gastadas).
 * Lo ven el cliente (en Hoy) y su profesional (en la ficha, solo con los bloques compartidos).
 * Funciones puras.
 */
import { formatFixed } from "./training";
import { mean } from "./stats";

/** Una semana (lunes a domingo). `null` = bloque no compartido o sin datos. */
export type WeekRow = {
  from: string;
  label: string;
  title: string;
  /** Entrenos de gimnasio y otras actividades (null si no se comparten). */
  workouts: number | null;
  activities: number | null;
  /** Minutos de ejercicio (gimnasio + actividades que se comparten). */
  minutes: number;
  /** % de comidas cumplidas, comidas cumplidas y con estado (null si no se comparte nutrición). */
  adherence: number | null;
  mealsDone: number;
  mealsTotal: number;
  /** Media diaria de kcal de los días con comidas. */
  kcalIn: number | null;
  /** Kcal quemadas con ejercicio, media diaria (estimación MET). null si no hay datos de ejercicio. */
  kcalOut: number | null;
  /** Peso medio de la semana = media de 7 días el domingo. */
  weight: number | null;
  /** Última cintura de la semana. */
  waist: number | null;
};

export type Voice = "you" | "client";

export type WeeklySummary = {
  sentences: string[];
  weightVsAdherence: string | null;
  kcalInOut: string | null;
};

const kg = (v: number) => `${formatFixed(Math.abs(v), 1)} kg`;
const kcal = (v: number) => formatFixed(Math.round(v));

/** «3 veces», «1 vez». */
const times = (n: number) => `${n} ${n === 1 ? "vez" : "veces"}`;

function duration(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Último valor no nulo anterior a la posición `i`. */
function prevValue<T>(rows: readonly T[], i: number, get: (r: T) => number | null): number | null {
  for (let j = i - 1; j >= 0; j--) {
    const v = get(rows[j]!);
    if (v != null) return v;
  }
  return null;
}

/** Frases de la semana anterior (la última fila) y relaciones con las semanas de `rows`. */
export function weeklySummary(
  rows: readonly WeekRow[],
  opts: { adherenceTarget: number; kcalGoal: number | null; voice?: Voice },
): WeeklySummary {
  const you = (opts.voice ?? "you") === "you";
  const v = (mine: string, theirs: string) => (you ? mine : theirs);
  const last = rows[rows.length - 1];
  if (!last) return { sentences: [], weightVsAdherence: null, kcalInOut: null };
  const i = rows.length - 1;
  const out: string[] = [];

  // Entrenos
  if (last.workouts != null || last.activities != null) {
    const w = last.workouts ?? 0;
    const a = last.activities ?? 0;
    if (!w && !a) {
      out.push(v("No registraste entrenos ni actividades.", "No registró entrenos ni actividades."));
    } else {
      const parts: string[] = [];
      if (w) parts.push(`${v("entrenaste", "entrenó")} en el gimnasio ${times(w)}`);
      if (a) parts.push(`${w ? "sumaste" : v("hiciste", "hizo")} ${a} ${a === 1 ? "actividad" : "actividades"}`.replace("sumaste", v("sumaste", "sumó")));
      const s = parts.join(" y ");
      out.push(`${s.charAt(0).toUpperCase()}${s.slice(1)}${last.minutes ? ` (${duration(last.minutes)} en total)` : ""}.`);
    }
  }

  // Plan de comidas
  if (last.adherence != null) {
    const target = opts.adherenceTarget;
    const ok = last.adherence >= target;
    out.push(
      `${v("Cumpliste", "Cumplió")} el ${last.adherence} % de las comidas del plan (${last.mealsDone} de ${last.mealsTotal}): ${
        ok ? `${v("llegaste", "llegó")} a ${v("tu", "su")} objetivo del ${target} %` : `por debajo de ${v("tu", "su")} objetivo del ${target} %`
      }.`,
    );
  } else if (last.mealsTotal === 0 && last.kcalIn == null && rows.some((r) => r.adherence != null || r.kcalIn != null)) {
    out.push(v("No anotaste comidas.", "No anotó comidas."));
  }
  if (last.kcalIn != null) {
    out.push(
      `${v("Comiste", "Comió")} de media ${kcal(last.kcalIn)} kcal al día${opts.kcalGoal ? ` (objetivo: ${kcal(opts.kcalGoal)})` : ""}.`,
    );
  }

  // Peso
  if (last.weight != null) {
    const prev = prevValue(rows, i, (r) => r.weight);
    const diff = prev == null ? null : Math.round((last.weight - prev) * 10) / 10;
    const change =
      diff == null
        ? ""
        : Math.abs(diff) < 0.05
          ? ", igual que la semana anterior"
          : `, ${kg(diff)} ${diff < 0 ? "menos" : "más"} que la semana anterior`;
    out.push(`${v("Tu", "Su")} peso medio (media de 7 días) fue de ${formatFixed(last.weight, 1)} kg${change}.`);
  }

  // Cintura
  if (last.waist != null) {
    const prev = prevValue(rows, i, (r) => r.waist);
    const diff = prev == null ? null : Math.round((last.waist - prev) * 10) / 10;
    out.push(
      `Cintura: ${formatFixed(last.waist, 1)} cm${
        diff == null || Math.abs(diff) < 0.05 ? "" : ` (${diff < 0 ? "−" : "+"}${formatFixed(Math.abs(diff), 1)} cm desde la anterior medida)`
      }.`,
    );
  }

  return { sentences: out, weightVsAdherence: weightVsAdherence(rows, opts.adherenceTarget, v), kcalInOut: kcalInOut(rows, v) };
}

/** Cambio semanal del peso medio frente a la semana anterior con peso (null si no hay con qué comparar). */
export function weeklyWeightChanges(rows: readonly WeekRow[]): (number | null)[] {
  return rows.map((r, i) => {
    if (r.weight == null) return null;
    const prev = rows[i - 1]?.weight;
    return prev == null ? null : Math.round((r.weight - prev) * 100) / 100;
  });
}

function movePhrase(change: number, v: (a: string, b: string) => string): string {
  if (Math.abs(change) < 0.05) return v("tu peso medio se mantuvo", "su peso medio se mantuvo");
  return `${v("tu", "su")} peso medio ${change < 0 ? "bajó" : "subió"} ${kg(change)} por semana`;
}

function weightVsAdherence(rows: readonly WeekRow[], target: number, v: (a: string, b: string) => string): string | null {
  const changes = weeklyWeightChanges(rows);
  const yes: number[] = [];
  const no: number[] = [];
  rows.forEach((r, i) => {
    const c = changes[i];
    if (c == null || r.adherence == null) return;
    (r.adherence >= target ? yes : no).push(c);
  });
  const n = rows.length;
  if (yes.length && no.length) {
    return `En las últimas ${n} semanas, cuando ${v("cumpliste", "cumplió")} el plan (${target} % o más) ${movePhrase(mean(yes)!, v)}; en las demás, ${movePhrase(mean(no)!, v).replace(/^(tu|su) peso medio /, "")}.`;
  }
  if (yes.length >= 2) return `En las semanas en que ${v("cumpliste", "cumplió")} el plan (${target} % o más), ${movePhrase(mean(yes)!, v)}.`;
  if (no.length >= 2) return `En las semanas por debajo del ${target} % de cumplimiento, ${movePhrase(mean(no)!, v)}.`;
  return null;
}

function kcalInOut(rows: readonly WeekRow[], v: (a: string, b: string) => string): string | null {
  const last = rows[rows.length - 1]!;
  const ins = rows.map((r) => r.kcalIn).filter((x): x is number => x != null);
  const outs = rows.map((r) => r.kcalOut).filter((x): x is number => x != null);
  if (!ins.length && !outs.length) return null;
  const parts: string[] = [];
  if (last.kcalIn != null || last.kcalOut != null) {
    const a = last.kcalIn != null ? `${v("comiste", "comió")} de media ${kcal(last.kcalIn)} kcal al día` : null;
    const b = last.kcalOut != null ? `con el ejercicio ${v("gastaste", "gastó")} unas ${kcal(last.kcalOut)}` : null;
    parts.push(`La semana pasada ${[a, b].filter(Boolean).join(" y ")}.`);
  }
  if (ins.length >= 2 && outs.length >= 2) {
    parts.push(`De media en estas ${rows.length} semanas: ${kcal(mean(ins)!)} consumidas y ${kcal(mean(outs)!)} gastadas con ejercicio al día.`);
  }
  parts.push("El gasto es una estimación solo del ejercicio (no incluye lo que el cuerpo gasta en reposo).");
  return parts.join(" ");
}
