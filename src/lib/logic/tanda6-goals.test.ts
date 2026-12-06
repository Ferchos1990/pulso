import { describe, expect, it } from "vitest";
import type { BodyEntry } from "./body";
import {
  celebratableKeys,
  elapsedShare,
  firstMonday,
  goalProgress,
  goalTitle,
  strengthBest,
  yearDataEnd,
  yearPeriods,
  type Goal,
  type GoalData,
} from "./goals";
import type { DayData, Goals } from "./nutrition";

const goal = (g: Partial<Goal>): Goal => ({
  id: "g1",
  year: 2026,
  kind: "frequency",
  period: "year",
  target: 10,
  scope: "all",
  sport: null,
  exerciseId: null,
  exerciseName: null,
  method: null,
  measure: null,
  baseline: null,
  achievedAt: null,
  createdAt: "2025-12-20T10:00:00Z",
  ...g,
});

const empty: GoalData = { workouts: [], activities: [], sets: [], body: [], nutrition: null };

const body = (date: string, v: Partial<BodyEntry>): BodyEntry => ({
  id: date,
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

describe("Metas · textos y periodos (tanda 6)", () => {
  it("títulos en lenguaje sencillo", () => {
    expect(goalTitle(goal({ kind: "frequency", scope: "gym", period: "week", target: 3 }))).toBe("Gimnasio: 3 sesiones por semana");
    expect(goalTitle(goal({ kind: "frequency", scope: "sport", sport: "run", period: "month", target: 8 }))).toBe("Correr: 8 sesiones por mes");
    expect(goalTitle(goal({ kind: "distance", sport: "row", target: 500 }))).toBe("Remo: 500 km en el año");
    expect(goalTitle(goal({ kind: "strength", exerciseName: "Press banca", method: "e1rm", target: 100 }))).toBe(
      "Press banca: 100 kg (1RM estimado)",
    );
    expect(goalTitle(goal({ kind: "body", measure: "weight", target: 75.5 }))).toBe("Peso: llegar a 75,5 kg (media de 7 días)");
    expect(goalTitle(goal({ kind: "nutrition", period: "week", target: 80 }))).toBe("Cumplir el plan el 80 % de las semanas");
  });

  it("semanas del año: las que empiezan en lunes dentro del año", () => {
    expect(firstMonday(2026)).toBe("2026-01-05");
    expect(yearDataEnd(2026)).toBe("2027-01-04");
    expect(yearPeriods(2026, "week", "2026-01-01")).toHaveLength(52);
    expect(yearPeriods(2026, "week", "2026-12-09")[0]!.from).toBe("2026-12-07");
    expect(yearPeriods(2026, "month", "2026-11-15").map((p) => p.from)).toEqual(["2026-11-01", "2026-12-01"]);
  });

  it("parte del año transcurrida desde que cuenta la meta", () => {
    expect(elapsedShare(goal({}), "2025-12-31")).toBe(0);
    expect(elapsedShare(goal({}), "2027-01-01")).toBe(1);
    expect(elapsedShare(goal({}), "2026-07-02")).toBeCloseTo(0.5, 1);
  });
});

describe("Metas · progreso (tanda 6)", () => {
  it("frecuencia semanal: semanas cumplidas y celebración solo de la semana en curso", () => {
    const g = goal({ kind: "frequency", scope: "gym", period: "week", target: 3, createdAt: "2026-11-30T08:00:00Z" });
    const d: GoalData = {
      ...empty,
      workouts: ["2026-11-30", "2026-12-02", "2026-12-04", "2026-12-08"].map((startedDay) => ({ startedDay })),
      // Las actividades no cuentan en una meta de gimnasio.
      activities: [{ sport: "run", startedDay: "2026-12-09", distanceM: 5000 }],
    };
    const p = goalProgress(g, d, "2026-12-09");
    expect(p.current).toBe(1);
    expect(p.periods).toMatchObject({ met: 1, total: 1 });
    expect(p.onTrack).toBe(true);
    expect(p.achievedKeys).toEqual(["W:2026-11-30"]);
    expect(celebratableKeys(g, p, "2026-12-09")).toEqual([]);

    const more = { ...d, workouts: [...d.workouts, { startedDay: "2026-12-09" }, { startedDay: "2026-12-10" }] };
    const p2 = goalProgress(g, more, "2026-12-10");
    expect(celebratableKeys(g, p2, "2026-12-10")).toEqual(["W:2026-12-07"]);
  });

  it("«todo» suma entrenos y actividades; un deporte, solo ese deporte", () => {
    const d: GoalData = {
      ...empty,
      workouts: [{ startedDay: "2026-03-01" }],
      activities: [
        { sport: "run", startedDay: "2026-03-02", distanceM: 10000 },
        { sport: "bike", startedDay: "2026-03-03", distanceM: 30000 },
      ],
    };
    expect(goalProgress(goal({ scope: "all" }), d, "2026-03-10").current).toBe(3);
    expect(goalProgress(goal({ scope: "sport", sport: "run" }), d, "2026-03-10").current).toBe(1);
  });

  it("distancia en el año con ritmo y meta cumplida", () => {
    const g = goal({ kind: "distance", sport: "run", target: 500 });
    const runs = (km: number) => ({ ...empty, activities: [{ sport: "run", startedDay: "2026-03-01", distanceM: km * 1000 }] });
    const ahead = goalProgress(g, runs(260), "2026-07-02");
    expect(ahead.current).toBe(260);
    expect(ahead.remaining).toBe(240);
    expect(ahead.onTrack).toBe(true);
    expect(goalProgress(g, runs(200), "2026-07-02").onTrack).toBe(false);
    const done = goalProgress(g, runs(510), "2026-07-02");
    expect(done.done).toBe(true);
    expect(done.achievedKeys).toEqual(["Y:2026"]);
    expect(celebratableKeys(g, done, "2026-07-02")).toEqual(["Y:2026"]);
    // Ya celebrada (achievedAt): no se repite.
    expect(celebratableKeys({ ...g, achievedAt: "2026-07-01T00:00:00Z" }, done, "2026-07-02")).toEqual([]);
  });

  it("fuerza por peso máximo o por 1RM estimado", () => {
    const sets = [
      { exerciseId: "e1", exerciseName: "Press banca", kg: 100, reps: 5, day: "2026-05-01" },
      { exerciseId: "e1", exerciseName: "Press banca", kg: 105, reps: 1, day: "2026-05-08" },
      { exerciseId: "e2", exerciseName: "Sentadilla", kg: 140, reps: 3, day: "2026-05-08" },
      { exerciseId: "e1", exerciseName: "Press banca", kg: 120, reps: 1, day: "2025-12-01" },
    ];
    const g = goal({ kind: "strength", exerciseId: "e1", exerciseName: "Press banca", method: "max", target: 110 });
    expect(strengthBest(g, sets, "2026-01-01", "2027-01-01")).toBe(105);
    expect(strengthBest({ ...g, method: "e1rm" }, sets, "2026-01-01", "2027-01-01")).toBe(116.7);
    expect(goalProgress(g, { ...empty, sets }, "2026-06-01").done).toBe(false);
    expect(goalProgress({ ...g, method: "e1rm" }, { ...empty, sets }, "2026-06-01").done).toBe(true);
  });

  it("cuerpo: peso con la media de 7 días, desde el valor de partida", () => {
    const g = goal({ kind: "body", measure: "weight", target: 75, baseline: 80 });
    const entries = [body("2026-03-01", { weight: 78 }), body("2026-03-03", { weight: 76 })];
    const p = goalProgress(g, { ...empty, body: entries }, "2026-03-05");
    expect(p.current).toBe(77); // media de 78 y 76
    expect(p.fraction).toBeCloseTo(0.6);
    expect(p.remaining).toBe(2);
    expect(p.done).toBe(false);
    expect(p.onTrack).toBe(true); // en marzo se esperaba ~79
    const reached = goalProgress(g, { ...empty, body: [...entries, body("2026-03-20", { weight: 74.8 })] }, "2026-03-21");
    expect(reached.done).toBe(true);
  });

  it("cuerpo: subir de valor (p. ej. ganar peso) y cintura", () => {
    const up = goal({ kind: "body", measure: "weight", target: 70, baseline: 65 });
    expect(goalProgress(up, { ...empty, body: [body("2026-02-01", { weight: 67 })] }, "2026-02-02").fraction).toBeCloseTo(0.4);
    const waist = goal({ kind: "body", measure: "waist", target: 80 });
    const p = goalProgress(waist, { ...empty, body: [body("2026-01-10", { waist: 90 }), body("2026-04-10", { waist: 85 })] }, "2026-04-11");
    expect(p.current).toBe(85);
    expect(p.fraction).toBeCloseTo(0.5); // sin valor de partida: el primero del año (90)
  });

  it("nutrición: % de semanas cerradas con el plan cumplido", () => {
    const goals: Goals = { kcal: 2000, protein: 100, carbs: 200, fat: 70 };
    const okDay: DayData = {
      entries: [
        { meal: "breakfast", kcal: 400, protein: 25, carbs: 0, fat: 0 },
        { meal: "lunch", kcal: 800, protein: 40, carbs: 0, fat: 0 },
        { meal: "dinner", kcal: 800, protein: 40, carbs: 0, fat: 0 },
      ],
      marks: {},
    };
    const data: Record<string, DayData> = {};
    for (let i = 0; i < 7; i++) data[`2026-11-${String(16 + i).padStart(2, "0")}`] = okDay; // semana del 16 nov: cumplida
    // Semana del 23 nov: sin registros (no cumplida). Semana del 30 nov: cerrada sin datos. Actual: 7 dic.
    const g = goal({ kind: "nutrition", period: "week", target: 50, createdAt: "2026-11-16T08:00:00Z" });
    const p = goalProgress(g, { ...empty, nutrition: { data, goals, plan: null, adherenceTarget: 80 } }, "2026-12-09");
    expect(p.periods).toMatchObject({ met: 1, total: 3 });
    expect(p.current).toBe(33);
    expect(p.onTrack).toBe(false);
    expect(p.done).toBe(false);
    expect(p.achievedKeys).toEqual(["W:2026-11-16"]);
    // Solo se celebra el último periodo cerrado (aquí no cumplido), no los antiguos.
    expect(celebratableKeys(g, p, "2026-12-09")).toEqual([]);
  });
});
