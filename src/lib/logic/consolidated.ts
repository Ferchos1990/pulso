/**
 * Informe consolidado: relaciona comida, ejercicio, peso y entrenamiento por semana o mes,
 * y lo resume en frases sencillas. Funciones puras.
 */
import type { SeriesKind } from "./periods";
import { formatFixed } from "./training";
import { mean, round } from "./stats";

/** Datos de un periodo ya calculados por cada sección. */
export type ConsolidatedPeriod = {
  label: string;
  /** Días del periodo transcurridos hasta hoy. */
  daysElapsed: number;
  /** Media diaria de kcal consumidas (días con comidas registradas) o null. */
  kcalIn: number | null;
  /** Kcal quemadas con ejercicio (gimnasio + actividades) en todo el periodo. */
  kcalBurned: number;
  /** Balance de kcal frente al objetivo (días completos) y número de esos días. */
  balance: number;
  balanceDays: number;
  /** % de comidas cumplidas o null. */
  adherence: number | null;
  /** Peso medio del periodo o null. */
  weight: number | null;
  /** Proteína media diaria (g) o null. */
  protein: number | null;
  /** Volumen de gimnasio (kg). */
  volume: number;
};

export type EnergyRow = { kcalIn: number | null; burnedPerDay: number; net: number | null };

/** Balance energético por periodo: media diaria consumida, quemada con ejercicio y su diferencia. */
export function energyRows(rows: readonly ConsolidatedPeriod[]): EnergyRow[] {
  return rows.map((r) => {
    const burnedPerDay = r.daysElapsed ? r.kcalBurned / r.daysElapsed : 0;
    return {
      kcalIn: r.kcalIn == null ? null : Math.round(r.kcalIn),
      burnedPerDay: Math.round(burnedPerDay),
      net: r.kcalIn == null ? null : Math.round(r.kcalIn - burnedPerDay),
    };
  });
}

/** Balance acumulado frente al objetivo (null hasta el primer periodo con días completos). */
export function cumulativeBalance(rows: readonly ConsolidatedPeriod[]): (number | null)[] {
  let acc: number | null = null;
  return rows.map((r) => {
    if (r.balanceDays) acc = (acc ?? 0) + r.balance;
    return acc == null ? null : Math.round(acc);
  });
}

/** Cambio del peso medio frente al periodo anterior con peso (null si no hay con qué comparar). */
export function weightChanges(weights: readonly (number | null)[]): (number | null)[] {
  let prev: number | null = null;
  return weights.map((w) => {
    if (w == null) return null;
    const c = prev == null ? null : round(w - prev, 2);
    prev = w;
    return c;
  });
}

const kg = (v: number) => `${formatFixed(Math.abs(v), 1)} kg`;

/** "bajaste de media 0,4 kg" / "subiste de media 0,2 kg" / "mantuviste el peso". */
export function changePhrase(v: number): string {
  if (Math.abs(v) < 0.05) return "mantuviste el peso";
  return `${v < 0 ? "bajaste" : "subiste"} de media ${kg(v)}`;
}

/** "bajaste 0,4 kg de media" para la segunda parte de la frase. */
function shortChange(v: number): string {
  if (Math.abs(v) < 0.05) return "mantuviste el peso";
  return `${v < 0 ? "bajaste" : "subiste"} ${kg(v)}`;
}

type Split = { yes: number[]; no: number[] };

function split<T>(items: readonly T[], test: (x: T) => boolean | null, value: (x: T) => number | null): Split {
  const out: Split = { yes: [], no: [] };
  for (const x of items) {
    const t = test(x);
    const v = value(x);
    if (t == null || v == null) continue;
    (t ? out.yes : out.no).push(v);
  }
  return out;
}

/**
 * Frases sencillas que relacionan las secciones. Solo se dicen cuando hay datos suficientes en
 * los dos grupos que se comparan.
 */
export function consolidatedInsights(
  rows: readonly ConsolidatedPeriod[],
  opts: { kind: SeriesKind; adherenceTarget: number; proteinGoal: number },
): string[] {
  const unit = opts.kind === "week" ? "semanas" : "meses";
  const out: string[] = [];
  const changes = weightChanges(rows.map((r) => r.weight));
  const withChange = rows.map((r, i) => ({ ...r, change: changes[i] ?? null }));

  // 1. Cumplimiento del plan frente al peso.
  const adh = split(
    withChange,
    (r) => (r.adherence == null ? null : r.adherence >= opts.adherenceTarget),
    (r) => r.change,
  );
  if (adh.yes.length && adh.no.length) {
    out.push(
      `Las ${unit} con un ${opts.adherenceTarget} % o más de cumplimiento ${changePhrase(mean(adh.yes)!)}; las demás, ${shortChange(mean(adh.no)!)}.`,
    );
  } else if (adh.yes.length >= 2) {
    out.push(`En las ${unit} con un ${opts.adherenceTarget} % o más de cumplimiento ${changePhrase(mean(adh.yes)!)}.`);
  } else if (adh.no.length >= 2) {
    out.push(`En las ${unit} por debajo del ${opts.adherenceTarget} % de cumplimiento ${changePhrase(mean(adh.no)!)}.`);
  }

  // 2. Balance de kcal frente al peso.
  const bal = split(
    withChange,
    (r) => (r.balanceDays ? r.balance < 0 : null),
    (r) => r.change,
  );
  if (bal.yes.length && bal.no.length) {
    out.push(
      `Las ${unit} en que comiste por debajo de tu objetivo de kcal ${changePhrase(mean(bal.yes)!)}; en las que comiste por encima, ${shortChange(mean(bal.no)!)}.`,
    );
  }

  // 3. Proteína frente al volumen de entrenamiento.
  const prot = split(
    rows,
    (r) => (r.protein == null || !r.volume ? null : r.protein >= opts.proteinGoal),
    (r) => (r.volume ? r.volume : null),
  );
  if (prot.yes.length && prot.no.length) {
    out.push(
      `Las ${unit} en que llegaste a tu objetivo de proteína (${opts.proteinGoal} g) entrenaste de media ${formatFixed(mean(prot.yes)!)} kg de volumen; las demás, ${formatFixed(mean(prot.no)!)} kg.`,
    );
  }

  // 4. Ejercicio.
  const burnDays = rows.reduce((s, r) => s + r.daysElapsed, 0);
  const burned = rows.reduce((s, r) => s + r.kcalBurned, 0);
  if (burned > 0 && burnDays) {
    out.push(`Con el ejercicio quemaste de media unas ${formatFixed(burned / burnDays)} kcal al día (estimación).`);
  }

  // 5. Balance acumulado y peso del primer al último periodo.
  const cum = cumulativeBalance(rows);
  const total = [...cum].reverse().find((v) => v != null);
  const ws = rows.map((r) => r.weight).filter((w): w is number => w != null);
  if (total != null && Math.abs(total) >= 1) {
    const dir = total < 0 ? "por debajo" : "por encima";
    const w = ws.length >= 2 ? `; en ese tiempo tu peso medio pasó de ${formatFixed(ws[0]!, 1)} a ${formatFixed(ws[ws.length - 1]!, 1)} kg` : "";
    out.push(`En total comiste ${formatFixed(Math.abs(total))} kcal ${dir} de tu objetivo en los días completos${w}.`);
  }
  return out;
}

/** Hoja del consolidado para exportar. */
export function consolidatedSheet(rows: readonly ConsolidatedPeriod[], titles: readonly string[]): (string | number | null)[][] {
  const energy = energyRows(rows);
  const cum = cumulativeBalance(rows);
  return [
    [
      "Periodo",
      "Kcal consumidas (media diaria)",
      "Kcal quemadas con ejercicio (media diaria)",
      "Diferencia (kcal/día)",
      "Balance frente al objetivo (kcal)",
      "Balance acumulado (kcal)",
      "Cumplimiento del plan (%)",
      "Peso medio (kg)",
      "Proteína media (g)",
      "Volumen de gimnasio (kg)",
    ],
    ...rows.map((r, i) => [
      titles[i] ?? r.label,
      energy[i]!.kcalIn,
      energy[i]!.burnedPerDay,
      energy[i]!.net,
      r.balanceDays ? Math.round(r.balance) : null,
      cum[i] ?? null,
      r.adherence,
      r.weight,
      r.protein == null ? null : Math.round(r.protein),
      Math.round(r.volume),
    ]),
  ];
}
