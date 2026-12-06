import { describe, expect, it } from "vitest";
import { goalInputSchema, goalRow } from "@/lib/validation/goals";
import { freeProgress, goalProgress, goalTitle, parseBodyTarget, progressLine, resolveBodyTarget, type Goal } from "./goals";

const goal = (g: Partial<Goal>): Goal => ({
  id: "g1",
  year: 2026,
  kind: "free",
  period: "year",
  target: 1,
  scope: null,
  sport: null,
  exerciseId: null,
  exerciseName: null,
  method: null,
  measure: null,
  baseline: null,
  achievedAt: null,
  createdAt: "2026-01-10T10:00:00Z",
  title: "Correr una maratón",
  deadline: null,
  stepsDone: 0,
  ...g,
});

const empty = { workouts: [], activities: [], sets: [], body: [], nutrition: null };

describe("«bajar 2 kg»: lectura del objetivo de cuerpo", () => {
  it("entiende cambios relativos", () => {
    expect(parseBodyTarget("bajar 2 kg")).toEqual({ change: -2 });
    expect(parseBodyTarget("Perder 1,5 kilos")).toEqual({ change: -1.5 });
    expect(parseBodyTarget("subir 3")).toEqual({ change: 3 });
    expect(parseBodyTarget("ganar 0.5 kg")).toEqual({ change: 0.5 });
    expect(parseBodyTarget("-2")).toEqual({ change: -2 });
    expect(parseBodyTarget("+ 1 kg")).toEqual({ change: 1 });
    expect(parseBodyTarget("bajar 3 cm de cintura")).toEqual({ change: -3 });
  });
  it("entiende valores absolutos", () => {
    expect(parseBodyTarget("75")).toEqual({ value: 75 });
    expect(parseBodyTarget("75,5 kg")).toEqual({ value: 75.5 });
    expect(parseBodyTarget("llegar a 70 kg")).toEqual({ value: 70 });
  });
  it("rechaza lo que no entiende", () => {
    expect(parseBodyTarget("")).toBeNull();
    expect(parseBodyTarget("bajar mucho")).toBeNull();
    expect(parseBodyTarget("bajar 0 kg")).toBeNull();
  });
  it("calcula el objetivo con el valor actual (media de 7 días)", () => {
    expect(resolveBodyTarget({ change: -2 }, 80.34)).toBe(78.3);
    expect(resolveBodyTarget({ change: 1.5 }, 60)).toBe(61.5);
    expect(resolveBodyTarget({ change: -2 }, null)).toBeNull();
    expect(resolveBodyTarget({ value: 75 }, null)).toBe(75);
  });
  it("el título dice cuánto bajar con el valor de partida", () => {
    const g = goal({ kind: "body", measure: "weight", target: 78.3, baseline: 80.3, title: null });
    expect(goalTitle(g)).toBe("Peso: bajar 2 kg, hasta 78,3 kg (media de 7 días)");
    expect(goalTitle(goal({ kind: "body", measure: "waist", target: 84, baseline: 80, title: null }))).toBe("Cintura: subir 4 cm, hasta 84 cm");
    expect(goalTitle(goal({ kind: "body", measure: "weight", target: 75, baseline: null, title: null }))).toBe(
      "Peso: llegar a 75 kg (media de 7 días)",
    );
  });
});

describe("Meta libre", () => {
  it("sin pasos: se cumple solo al marcarla", () => {
    const p = goalProgress(goal({}), empty, "2026-06-01");
    expect(p.done).toBe(false);
    expect(p.fraction).toBe(0);
    expect(p.onTrack).toBeNull();
    expect(progressLine(goal({}), p)).toBe("Sin fecha límite");
    const d = freeProgress(goal({ achievedAt: "2026-05-01T10:00:00Z" }), "2026-06-01");
    expect(d.done).toBe(true);
    expect(d.fraction).toBe(1);
    expect(d.achievedKeys).toEqual(["Y:2026"]);
  });
  it("con pasos: progreso por pasos", () => {
    const g = goal({ target: 4, stepsDone: 1 });
    const p = freeProgress(g, "2026-06-01");
    expect(p.fraction).toBe(0.25);
    expect(progressLine(g, p)).toBe("1 de 4 pasos");
  });
  it("fecha límite: días que quedan o fecha pasada", () => {
    expect(freeProgress(goal({ deadline: "2026-06-11" }), "2026-06-01").paceText).toMatch(/quedan 10 días/);
    expect(freeProgress(goal({ deadline: "2026-06-01" }), "2026-06-01").paceText).toBe("La fecha límite es hoy.");
    expect(freeProgress(goal({ deadline: "2026-05-01" }), "2026-06-01").paceText).toMatch(/^La fecha límite era/);
  });
  it("el título es el texto del usuario", () => {
    expect(goalTitle(goal({}))).toBe("Correr una maratón");
  });
});

describe("Validación de metas nuevas", () => {
  it("meta libre: texto obligatorio, pasos 0 o 2–100, fecha del mismo año", () => {
    const ok = goalInputSchema.safeParse({ kind: "free", year: 2026, title: " Maratón ", deadline: "2026-10-25", steps: 4 });
    expect(ok.success).toBe(true);
    if (ok.success) {
      const row = goalRow(ok.data);
      expect(row).toMatchObject({ kind: "free", period: "year", target: 4, title: "Maratón", deadline: "2026-10-25" });
    }
    expect(goalInputSchema.safeParse({ kind: "free", year: 2026, title: "", deadline: null, steps: 0 }).success).toBe(false);
    expect(goalInputSchema.safeParse({ kind: "free", year: 2026, title: "X", deadline: null, steps: 1 }).success).toBe(false);
    expect(goalInputSchema.safeParse({ kind: "free", year: 2026, title: "X", deadline: "2027-01-05", steps: 0 }).success).toBe(false);
    const noSteps = goalInputSchema.safeParse({ kind: "free", year: 2026, title: "X", deadline: null, steps: 0 });
    expect(noSteps.success && goalRow(noSteps.data).target).toBe(1);
  });
  it("cuerpo: acepta «bajar 2 kg» (cambio) o un valor", () => {
    expect(goalInputSchema.safeParse({ kind: "body", year: 2026, target: null, change: -2, measure: "weight" }).success).toBe(true);
    expect(goalInputSchema.safeParse({ kind: "body", year: 2026, target: 75, change: null, measure: "weight" }).success).toBe(true);
    expect(goalInputSchema.safeParse({ kind: "body", year: 2026, target: 75, measure: "weight" }).success).toBe(true);
    expect(goalInputSchema.safeParse({ kind: "body", year: 2026, target: null, change: null, measure: "weight" }).success).toBe(false);
    const p = goalInputSchema.safeParse({ kind: "body", year: 2026, target: null, change: -2, measure: "weight" });
    expect(p.success && goalRow(p.data, 78.3).target).toBe(78.3);
  });
});
