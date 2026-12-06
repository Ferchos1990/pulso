import { describe, expect, it } from "vitest";
import type { BodyEntry } from "./body";
import {
  closestGoals,
  goalProgress,
  goalSeries,
  goalShortTitle,
  goalStatus,
  goalsSummary,
  goalsSummaryText,
  goalValueText,
  requiredPace,
  type Goal,
  type GoalData,
  type GoalProgress,
} from "./goals";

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

const body = (date: string, weight: number): BodyEntry => ({
  id: date,
  date,
  weight,
  fat: null,
  waist: null,
  chest: null,
  hip: null,
  arm: null,
  thigh: null,
  skinfolds: {},
  sum: null,
});

const run = (day: string, km: number) => ({ sport: "run", startedDay: day, distanceM: km * 1000 });

describe("Metas · nombre corto (tanda 7)", () => {
  it("nombres cortos de cada tipo", () => {
    expect(goalShortTitle(goal({ kind: "distance", sport: "run", target: 100 }))).toBe("Correr 100 km");
    expect(goalShortTitle(goal({ kind: "distance", sport: "row", period: "month", target: 20 }))).toBe("Remar 20 km al mes");
    expect(goalShortTitle(goal({ kind: "frequency", scope: "all", period: "week", target: 3 }))).toBe("Entrenar 3 veces por semana");
    expect(goalShortTitle(goal({ kind: "frequency", scope: "gym", period: "month", target: 1 }))).toBe("Ir al gimnasio 1 vez al mes");
    expect(goalShortTitle(goal({ kind: "frequency", scope: "sport", sport: "swim", period: "year", target: 50 }))).toBe("Nadar 50 veces");
    expect(goalShortTitle(goal({ kind: "strength", exerciseName: "Press banca", method: "max", target: 80 }))).toBe("Press banca 80 kg");
    expect(goalShortTitle(goal({ kind: "strength", exerciseName: "Sentadilla", method: "e1rm", target: 120 }))).toBe("Sentadilla 120 kg (1RM)");
    expect(goalShortTitle(goal({ kind: "body", measure: "weight", target: 78, baseline: 80 }))).toBe("Bajar 2 kg");
    expect(goalShortTitle(goal({ kind: "body", measure: "weight", target: 71.5, baseline: 70 }))).toBe("Subir 1,5 kg");
    expect(goalShortTitle(goal({ kind: "body", measure: "waist", target: 80, baseline: 83 }))).toBe("Bajar 3 cm de cintura");
    expect(goalShortTitle(goal({ kind: "body", measure: "weight", target: 75, baseline: null }))).toBe("Llegar a 75 kg");
    expect(goalShortTitle(goal({ kind: "free", title: "  Correr una maratón " }))).toBe("Correr una maratón");
    expect(goalShortTitle(goal({ kind: "nutrition", period: "week", target: 80 }))).toBe("Plan cumplido el 80 % de las semanas");
  });
});

describe("Metas · valor sobre objetivo (tanda 7)", () => {
  it("acumuladas, periódicas, fuerza, cuerpo y libres", () => {
    const today = "2026-06-30";
    const dist = goal({ kind: "distance", sport: "run", target: 100 });
    const data: GoalData = { ...empty, activities: [run("2026-02-01", 30), run("2026-05-01", 32)] };
    expect(goalValueText(dist, goalProgress(dist, data, today))).toBe("62 / 100 km");

    const weekly = goal({ kind: "frequency", scope: "all", period: "week", target: 3 });
    const wd: GoalData = { ...empty, workouts: [{ startedDay: "2026-06-29" }, { startedDay: "2026-06-30" }] };
    expect(goalValueText(weekly, goalProgress(weekly, wd, today))).toBe("2 / 3");

    const str = goal({ kind: "strength", exerciseName: "Press banca", method: "max", target: 80 });
    expect(goalValueText(str, goalProgress(str, empty, today))).toBe("— / 80 kg");
    const sd: GoalData = { ...empty, sets: [{ exerciseId: null, exerciseName: "Press banca", kg: 72.5, reps: 5, day: "2026-03-01" }] };
    expect(goalValueText(str, goalProgress(str, sd, today))).toBe("72,5 / 80 kg");

    const lose = goal({ kind: "body", measure: "weight", target: 78, baseline: 80 });
    const bd: GoalData = { ...empty, body: [body("2026-06-30", 79.4)] };
    expect(goalValueText(lose, goalProgress(lose, bd, today))).toBe("0,6 / 2 kg");
    // Si ha subido en lugar de bajar, no muestra un número negativo.
    expect(goalValueText(lose, goalProgress(lose, { ...empty, body: [body("2026-06-30", 81)] }, today))).toBe("0 / 2 kg");
    const abs = goal({ kind: "body", measure: "weight", target: 75, baseline: null });
    expect(goalValueText(abs, goalProgress(abs, bd, today))).toBe("79,4 → 75 kg");

    const steps = goal({ kind: "free", target: 4, stepsDone: 2, title: "Maratón" });
    expect(goalValueText(steps, goalProgress(steps, empty, today))).toBe("2 / 4 pasos");
    const free = goal({ kind: "free", target: 1, title: "Nadar crol" });
    expect(goalValueText(free, goalProgress(free, empty, today))).toBe("");
  });
});

const prog = (p: Partial<GoalProgress>): Pick<GoalProgress, "done" | "onTrack" | "fraction"> => ({
  done: false,
  onTrack: null,
  fraction: 0,
  ...p,
});

describe("Metas · estado, resumen y Hoy (tanda 7)", () => {
  it("estado de la barra", () => {
    expect(goalStatus(prog({ done: true, onTrack: false }))).toBe("done");
    expect(goalStatus(prog({ onTrack: true }))).toBe("onTrack");
    expect(goalStatus(prog({ onTrack: false }))).toBe("behind");
    expect(goalStatus(prog({}))).toBe("pending");
  });

  it("resumen del año", () => {
    const items = [
      { progress: prog({ done: true, fraction: 1 }) },
      { progress: prog({ onTrack: true, fraction: 0.5 }) },
      { progress: prog({ onTrack: true, fraction: 0.4 }) },
      { progress: prog({ onTrack: false, fraction: 0.1 }) },
    ];
    const s = goalsSummary(items);
    expect(s).toEqual({ total: 4, done: 1, onTrack: 2, behind: 1, fraction: 0.5 });
    expect(goalsSummaryText(s)).toBe("1 de 4 metas cumplidas · 2 van a buen ritmo");
    expect(goalsSummaryText(goalsSummary([{ progress: prog({ onTrack: true }) }]))).toBe("0 de 1 meta cumplida · 1 va a buen ritmo");
    expect(goalsSummaryText(goalsSummary([{ progress: prog({}) }]))).toBe("0 de 1 meta cumplida");
    expect(goalsSummary([]).fraction).toBe(0);
  });

  it("las 3 más cerca de cumplirse, sin las cumplidas", () => {
    const items = [
      { id: "a", progress: prog({ fraction: 0.2 }) },
      { id: "b", progress: prog({ done: true, fraction: 1 }) },
      { id: "c", progress: prog({ fraction: 0.9 }) },
      { id: "d", progress: prog({ fraction: 0.5 }) },
      { id: "e", progress: prog({ fraction: 0.5 }) },
    ];
    expect(closestGoals(items).map((i) => i.id)).toEqual(["c", "d", "e"]);
    expect(closestGoals([{ id: "x", progress: prog({ done: true }) }])).toEqual([]);
  });
});

describe("Metas · ritmo necesario (tanda 7)", () => {
  it("acumuladas: lo que falta repartido en las semanas que quedan", () => {
    const dist = goal({ kind: "distance", sport: "run", target: 100 });
    const data: GoalData = { ...empty, activities: [run("2026-02-01", 62)] };
    // Del 1 de octubre a fin de año quedan 92 días (13,1 semanas): 38 / 13,1 ≈ 2,9 → «unos 3 km».
    expect(requiredPace(dist, goalProgress(dist, data, "2026-10-01"), "2026-10-01")).toBe("Te faltan 38 km: unos 3 km por semana.");
    // Última semana: solo lo que falta.
    expect(requiredPace(dist, goalProgress(dist, data, "2026-12-28"), "2026-12-28")).toBe("Te faltan 38 km antes de fin de año.");
    // Cumplida o año terminado: nada.
    expect(requiredPace(dist, goalProgress(dist, { ...empty, activities: [run("2026-02-01", 120)] }, "2026-10-01"), "2026-10-01")).toBeNull();
    expect(requiredPace(dist, goalProgress(dist, data, "2027-01-02"), "2027-01-02")).toBeNull();
  });

  it("constancia del año: por semana o, si sale menos de 1, al mes", () => {
    const freq = goal({ kind: "frequency", scope: "all", target: 150 });
    const p = goalProgress(freq, empty, "2026-10-01");
    expect(requiredPace(freq, p, "2026-10-01")).toBe("Te faltan 150 sesiones: unas 11 por semana.");
    const few = goal({ kind: "frequency", scope: "all", target: 6 });
    expect(requiredPace(few, goalProgress(few, empty, "2026-10-01"), "2026-10-01")).toBe("Te faltan 6 sesiones: unas 2 al mes.");
  });

  it("semanales: lo que falta esta semana", () => {
    const weekly = goal({ kind: "frequency", scope: "all", period: "week", target: 3 });
    const wd: GoalData = { ...empty, workouts: [{ startedDay: "2026-06-29" }] };
    expect(requiredPace(weekly, goalProgress(weekly, wd, "2026-06-30"), "2026-06-30")).toBe("Esta semana te faltan 2 sesiones.");
    const two: GoalData = { ...empty, workouts: [{ startedDay: "2026-06-29" }, { startedDay: "2026-06-30" }] };
    expect(requiredPace(weekly, goalProgress(weekly, two, "2026-06-30"), "2026-06-30")).toBe("Esta semana te falta 1 sesión.");
    const monthly = goal({ kind: "distance", sport: "run", period: "month", target: 20 });
    const md: GoalData = { ...empty, activities: [run("2026-06-02", 25)] };
    expect(requiredPace(monthly, goalProgress(monthly, md, "2026-06-30"), "2026-06-30")).toBe("Este mes ya la tienes cumplida.");
  });

  it("fuerza y cuerpo", () => {
    const str = goal({ kind: "strength", exerciseName: "Press banca", method: "max", target: 80 });
    expect(requiredPace(str, goalProgress(str, empty, "2026-07-01"), "2026-07-01")).toBe(
      "Registra una serie de Press banca para ver cuánto te falta.",
    );
    const sd: GoalData = { ...empty, sets: [{ exerciseId: null, exerciseName: "Press banca", kg: 74, reps: 3, day: "2026-03-01" }] };
    // 6 kg en 184 días (≈ 6 meses): 1 kg al mes.
    expect(requiredPace(str, goalProgress(str, sd, "2026-07-01"), "2026-07-01")).toBe("Te faltan 6 kg: unos 1 kg al mes.");

    const lose = goal({ kind: "body", measure: "weight", target: 78, baseline: 80 });
    const bd: GoalData = { ...empty, body: [body("2026-10-01", 79.4)] };
    expect(requiredPace(lose, goalProgress(lose, bd, "2026-10-01"), "2026-10-01")).toBe("Te faltan 1,4 kg: unos 0,1 kg por semana.");
    // Nunca propone más de 1 kg de peso por semana.
    const big = goal({ kind: "body", measure: "weight", target: 70, baseline: 80 });
    expect(requiredPace(big, goalProgress(big, { ...empty, body: [body("2026-11-20", 80)] }, "2026-11-20"), "2026-11-20")).toBe("Te faltan 10 kg.");
    expect(requiredPace(lose, goalProgress(lose, empty, "2026-10-01"), "2026-10-01")).toBe(
      "Registra tu peso en Cuerpo para ver cuánto te falta.",
    );
  });

  it("metas libres: pasos que faltan", () => {
    const g = goal({ kind: "free", target: 4, stepsDone: 1, deadline: "2026-10-12", title: "Maratón" });
    expect(requiredPace(g, goalProgress(g, empty, "2026-06-01"), "2026-06-01")).toBe("Te faltan 3 pasos antes del 12 oct.");
    const one = goal({ kind: "free", target: 2, stepsDone: 1, title: "Maratón" });
    expect(requiredPace(one, goalProgress(one, empty, "2026-06-01"), "2026-06-01")).toBe("Te falta 1 paso.");
    expect(requiredPace(goal({ kind: "free", target: 1 }), goalProgress(goal({ kind: "free", target: 1 }), empty, "2026-06-01"), "2026-06-01")).toBeNull();
  });
});

describe("Metas · evolución para el gráfico (tanda 7)", () => {
  it("acumuladas: total al final de cada semana y ritmo necesario", () => {
    const dist = goal({ kind: "distance", sport: "run", target: 100, createdAt: "2026-06-01T10:00:00Z" });
    const data: GoalData = { ...empty, activities: [run("2026-06-02", 5), run("2026-06-10", 7), run("2026-05-20", 50)] };
    const s = goalSeries(dist, data, "2026-06-17")!;
    expect(s.type).toBe("line");
    expect(s.points.map((p) => p.key)).toEqual(["2026-06-01", "2026-06-08", "2026-06-15"]);
    expect(s.points.map((p) => p.value)).toEqual([5, 12, 12]);
    expect(s.goal).toBe(100);
    expect(s.expected).toHaveLength(3);
    expect(s.expected![0]!).toBeGreaterThan(0);
    expect(s.expected![2]!).toBeGreaterThan(s.expected![0]!);
  });

  it("semanales: valor de cada semana (barras) con el objetivo", () => {
    const weekly = goal({ kind: "frequency", scope: "all", period: "week", target: 3, createdAt: "2026-06-01T10:00:00Z" });
    const wd: GoalData = { ...empty, workouts: [{ startedDay: "2026-06-01" }, { startedDay: "2026-06-09" }, { startedDay: "2026-06-10" }] };
    const s = goalSeries(weekly, wd, "2026-06-10")!;
    expect(s.type).toBe("bar");
    expect(s.points.map((p) => p.value)).toEqual([1, 2]);
    expect(s.goal).toBe(3);
  });

  it("fuerza: mejor marca de cada sesión; cuerpo: la serie de la medida", () => {
    const str = goal({ kind: "strength", exerciseName: "Press banca", method: "max", target: 80 });
    const sd: GoalData = {
      ...empty,
      sets: [
        { exerciseId: null, exerciseName: "Press banca", kg: 70, reps: 5, day: "2026-03-01" },
        { exerciseId: null, exerciseName: "Press banca", kg: 72.5, reps: 3, day: "2026-03-01" },
        { exerciseId: null, exerciseName: "Press banca", kg: 75, reps: 1, day: "2026-03-08" },
        { exerciseId: null, exerciseName: "Press banca", kg: 90, reps: 1, day: "2026-07-01" },
      ],
    };
    expect(goalSeries(str, sd, "2026-06-01")!.points.map((p) => p.value)).toEqual([72.5, 75]);

    const lose = goal({ kind: "body", measure: "waist", target: 80, baseline: 83 });
    const bd: GoalData = {
      ...empty,
      body: [
        { ...body("2025-12-01", 80), waist: 85 },
        { ...body("2026-02-01", 80), waist: 83 },
        { ...body("2026-04-01", 80), waist: 82 },
      ],
    };
    expect(goalSeries(lose, bd, "2026-06-01")!.points.map((p) => p.value)).toEqual([83, 82]);
    expect(goalSeries(goal({ kind: "free" }), empty, "2026-06-01")).toBeNull();
  });

  it("muchos registros diarios se agrupan por semanas", () => {
    const g = goal({ kind: "body", measure: "weight", target: 70, baseline: 80 });
    const entries: BodyEntry[] = [];
    for (let i = 0; i < 60; i++) {
      const d = new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
      entries.push(body(d, 80 - i * 0.05));
    }
    const s = goalSeries(g, { ...empty, body: entries }, "2026-06-01")!;
    expect(s.points.length).toBeLessThanOrEqual(10);
    expect(s.points[0]!.key).toBe("2026-01-05");
  });
});

describe("día de creación en hora de Madrid", () => {
  it("una meta creada a las 00:30 de Madrid (23:30 UTC del día anterior) cuenta desde ese día", async () => {
    const { goalStartDay, madridDay } = await import("./goals");
    expect(madridDay("2026-12-06T23:30:00+00:00")).toBe("2026-12-07");
    expect(madridDay("2026-07-01T21:59:00Z")).toBe("2026-07-01");
    expect(madridDay("2026-03-01")).toBe("2026-03-01");
    expect(goalStartDay({ year: 2026, createdAt: "2026-12-06T23:30:00+00:00" })).toBe("2026-12-07");
  });
});
