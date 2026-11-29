import { describe, expect, it } from "vitest";
import type { BodyEntry } from "./body";
import { bodyTableRows, bodyTableSheet, dayLabel, monthLabel, usedColumns } from "./body-table";
import {
  changePhrase,
  consolidatedInsights,
  consolidatedSheet,
  cumulativeBalance,
  energyRows,
  weightChanges,
  type ConsolidatedPeriod,
} from "./consolidated";
import { lastPeriods } from "./periods";
import type { ActivityLite, WorkoutLite } from "./reports";
import { exerciseKcalByPeriod, muscleGroupFrequency, sportSeries, sportTotals } from "./section-reports";
import { linearTrend, mean } from "./stats";

let n = 0;
const entry = (date: string, v: Partial<BodyEntry> = {}): BodyEntry => ({
  id: String(++n).padStart(4, "0"),
  date,
  weight: null,
  fat: null,
  waist: null,
  chest: null,
  hip: null,
  arm: null,
  thigh: null,
  skinfolds: {},
  sum: null,
  ...v,
});

describe("linearTrend", () => {
  it("ajusta una recta exacta", () => {
    expect(linearTrend([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  });
  it("ignora huecos y no extrapola fuera de los datos", () => {
    const t = linearTrend([null, 2, null, 4, null])!;
    expect(t[0]).toBeNull();
    expect(t[1]).toBeCloseTo(2);
    expect(t[2]).toBeCloseTo(3);
    expect(t[3]).toBeCloseTo(4);
    expect(t[4]).toBeNull();
  });
  it("con menos de dos puntos → null", () => {
    expect(linearTrend([null, 5])).toBeNull();
  });
  it("mean ignora nulos", () => {
    expect(mean([1, null, 3])).toBe(2);
    expect(mean([])).toBeNull();
  });
});

describe("bodyTableRows", () => {
  const es = [
    entry("2026-10-03", { weight: 80, waist: 90, skinfolds: { triceps: 10, biceps: 5 } }),
    entry("2026-10-20", { weight: 79 }),
    entry("2026-11-02", { weight: 78.4, waist: 88.5, sum: 14 }),
  ];

  it("por registro: más reciente primero y diferencia con la fila anterior que tiene la medida", () => {
    const rows = bodyTableRows(es, "entry");
    expect(rows.map((r) => r.date)).toEqual(["2026-11-02", "2026-10-20", "2026-10-03"]);
    expect(rows[0]!.diffs.weight).toBe(-0.6);
    expect(rows[0]!.diffs.waist).toBe(-1.5); // compara con el 3 oct (el 20 oct no tiene cintura)
    expect(rows[2]!.diffs.weight).toBeUndefined();
    expect(rows[0]!.entry?.id).toBe(es[2]!.id);
  });

  it("calcula el sumatorio de pliegues si no está guardado", () => {
    const rows = bodyTableRows(es, "entry");
    expect(rows[2]!.values.sum).toBe(15);
    expect(rows[0]!.diffs.sum).toBe(-1);
  });

  it("por mes: media del mes", () => {
    const rows = bodyTableRows(es, "month");
    expect(rows.map((r) => r.date)).toEqual(["2026-11-01", "2026-10-01"]);
    expect(rows[1]!.values.weight).toBe(79.5);
    expect(rows[1]!.count).toBe(2);
    expect(rows[0]!.diffs.weight).toBe(-1.1);
    expect(rows[0]!.entry).toBeNull();
  });

  it("columnas usadas y hoja para Excel", () => {
    const rows = bodyTableRows(es, "entry");
    expect(usedColumns(rows).map((c) => c.key)).toEqual(["weight", "waist", "biceps", "triceps", "sum"]);
    const sheet = bodyTableSheet(rows, "entry");
    expect(sheet[0]![0]).toBe("Fecha");
    expect(sheet[0]![1]).toBe("Peso (kg)");
    expect(sheet[1]![0]).toBe("2026-10-03");
    expect(sheet[3]![1]).toBe(78.4);
    expect(sheet[0]).toHaveLength(17);
    const month = bodyTableSheet(bodyTableRows(es, "month"), "month");
    expect(month[0]!.slice(0, 2)).toEqual(["Mes", "Registros"]);
    expect(month[1]!.slice(0, 2)).toEqual(["2026-10", 2]);
  });

  it("etiquetas compactas", () => {
    expect(dayLabel("2026-11-02")).toBe("02/11/26");
    expect(monthLabel("2026-11-01")).toBe("nov 2026");
  });
});

describe("informes de sección", () => {
  const periods = lastPeriods("week", 2, "2026-11-25"); // semanas del 16 y del 23 nov
  const acts: ActivityLite[] = [
    { id: "a", sport: "run", startedAt: "2026-11-17T08:00:00Z", durationSeconds: 3600, distanceM: 10000 },
    { id: "b", sport: "run", startedAt: "2026-11-24T08:00:00Z", durationSeconds: 1800, distanceM: 5000 },
    { id: "c", sport: "padel", startedAt: "2026-11-24T18:00:00Z", durationSeconds: 3600, distanceM: 0 },
    { id: "d", sport: "swim", startedAt: "2026-11-01T08:00:00Z", durationSeconds: 3600, distanceM: 2000 },
  ];

  it("sportTotals con kcal MET", () => {
    const t = sportTotals(acts, 70);
    expect(t[0]).toMatchObject({ sport: "run", sessions: 2, km: 15 });
    expect(t[0]!.kcal).toBe(686 + 343);
  });

  it("sportSeries agrupa el resto en «Otros» y deja fuera lo que no está en los periodos", () => {
    const s = sportSeries(periods, acts, "sessions", 70, 1);
    expect(s.map((x) => x.name)).toEqual(["Correr", "Otros"]);
    expect(s[0]!.values).toEqual([1, 1]);
    expect(s[1]!.values).toEqual([0, 1]);
  });

  it("muscleGroupFrequency cuenta cada sesión una vez por grupo", () => {
    const f = muscleGroupFrequency(
      periods,
      [
        { startedAt: "2026-11-17T08:00:00Z", groups: ["chest", "chest", "arms"] },
        { startedAt: "2026-11-24T08:00:00Z", groups: ["legs"] },
      ],
      ["chest", "legs", "arms"],
    );
    expect(f).toEqual({ chest: [1, 0], legs: [0, 1], arms: [1, 0] });
  });

  it("exerciseKcalByPeriod suma gimnasio (MET 5) y actividades", () => {
    const ws: WorkoutLite[] = [{ id: "w", name: "A", startedAt: "2026-11-24T10:00:00Z", durationSeconds: 3600, volume: 1000 }];
    const b = exerciseKcalByPeriod(periods, ws, acts, null);
    expect(b[1]!.gym).toBe(375);
    expect(b[1]!.activity).toBe(368 + 450);
    expect(b[1]!.total).toBe(375 + 818);
  });
});

describe("consolidado", () => {
  const row = (v: Partial<ConsolidatedPeriod>): ConsolidatedPeriod => ({
    label: "x",
    daysElapsed: 7,
    kcalIn: null,
    kcalBurned: 0,
    balance: 0,
    balanceDays: 0,
    adherence: null,
    weight: null,
    protein: null,
    volume: 0,
    ...v,
  });

  it("energyRows: media diaria quemada y diferencia", () => {
    expect(energyRows([row({ kcalIn: 2100, kcalBurned: 2100 })])).toEqual([{ kcalIn: 2100, burnedPerDay: 300, net: 1800 }]);
    expect(energyRows([row({})])[0]!.net).toBeNull();
  });

  it("cumulativeBalance y weightChanges", () => {
    expect(cumulativeBalance([row({}), row({ balance: -500, balanceDays: 3 }), row({}), row({ balance: 200, balanceDays: 2 })])).toEqual([
      null,
      -500,
      -500,
      -300,
    ]);
    expect(weightChanges([80, null, 79.5, 79.6])).toEqual([null, null, -0.5, 0.1]);
  });

  it("changePhrase", () => {
    expect(changePhrase(-0.43)).toBe("bajaste de media 0,4 kg");
    expect(changePhrase(0.2)).toBe("subiste de media 0,2 kg");
    expect(changePhrase(0.01)).toBe("mantuviste el peso");
  });

  it("frases que relacionan cumplimiento, balance, proteína y ejercicio", () => {
    const rows = [
      row({ weight: 80, adherence: 90, balance: -1000, balanceDays: 7, protein: 130, volume: 10000, kcalBurned: 1400 }),
      row({ weight: 79.5, adherence: 85, balance: -800, balanceDays: 7, protein: 125, volume: 12000, kcalBurned: 1400 }),
      row({ weight: 79.7, adherence: 60, balance: 600, balanceDays: 7, protein: 90, volume: 8000, kcalBurned: 1400 }),
    ];
    const s = consolidatedInsights(rows, { kind: "week", adherenceTarget: 80, proteinGoal: 120 });
    expect(s[0]).toBe("Las semanas con un 80 % o más de cumplimiento bajaste de media 0,5 kg; las demás, subiste 0,2 kg.");
    expect(s[1]).toBe("Las semanas en que comiste por debajo de tu objetivo de kcal bajaste de media 0,5 kg; en las que comiste por encima, subiste 0,2 kg.");
    expect(s[2]).toContain("entrenaste de media 11.000 kg de volumen; las demás, 8000 kg");
    expect(s[3]).toBe("Con el ejercicio quemaste de media unas 200 kcal al día (estimación).");
    expect(s[4]).toBe("En total comiste 1200 kcal por debajo de tu objetivo en los días completos; en ese tiempo tu peso medio pasó de 80,0 a 79,7 kg.");
  });

  it("sin datos no dice nada", () => {
    expect(consolidatedInsights([row({}), row({})], { kind: "month", adherenceTarget: 80, proteinGoal: 120 })).toEqual([]);
  });

  it("hoja del consolidado", () => {
    const sheet = consolidatedSheet([row({ kcalIn: 2000, balance: -100, balanceDays: 1, weight: 80 })], ["Semana del 23 nov"]);
    expect(sheet[0]).toHaveLength(10);
    expect(sheet[1]).toEqual(["Semana del 23 nov", 2000, 0, 2000, -100, -100, null, 80, null, 0]);
  });
});

describe("alignedSeries y parseReportView", () => {
  it("alinea dos medidas por fecha", async () => {
    const { alignedSeries } = await import("./body");
    const es = [entry("2026-01-01", { weight: 80 }), entry("2026-01-05", { waist: 90 }), entry("2026-01-09", { fat: 20 })];
    expect(alignedSeries(es, ["weight", "waist"])).toEqual({
      dates: ["2026-01-01", "2026-01-05"],
      values: [
        [80, null],
        [null, 90],
      ],
    });
  });
  it("vista por defecto semanal", async () => {
    const { parseReportView } = await import("./periods");
    expect(parseReportView("mensual").kind).toBe("month");
    expect(parseReportView(undefined)).toEqual({ vista: "semanal", kind: "week" });
  });
});
