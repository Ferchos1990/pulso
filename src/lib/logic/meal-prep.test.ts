import { describe, expect, it } from "vitest";
import {
  batchPortion,
  copyWeek,
  foodsTotals,
  parseFoods,
  perServing,
  plannedDay,
  prepAdherence,
  remainingServings,
  servingsLabel,
  weekDays,
  withGrams,
  type PrepFood,
  type PrepSlot,
} from "./meal-prep";

const f = (name: string, grams: number, kcal: number, protein = 0, carbs = 0, fat = 0): PrepFood => ({
  foodId: null,
  name,
  grams,
  kcal,
  protein,
  carbs,
  fat,
});

const batch = { id: "b1", servings: 4, ingredients: [f("Pollo", 600, 990, 186, 0, 21), f("Arroz", 400, 1400, 28, 308, 4)] };

const slot = (day: string, meal: PrepSlot["meal"], kcal: number, extra: Partial<PrepSlot> = {}): PrepSlot => ({
  id: `${day}${meal}`,
  day,
  meal,
  batchId: null,
  servings: 1,
  name: "X",
  foods: [f("X", 100, kcal, 30, 50, 10)],
  status: null,
  proposedBy: null,
  ...extra,
});

describe("lotes", () => {
  it("calcula kcal y macros por ración (total ÷ raciones)", () => {
    expect(foodsTotals(batch.ingredients)).toEqual({ kcal: 2390, protein: 214, carbs: 308, fat: 25 });
    expect(perServing(batch)).toEqual({ kcal: 598, protein: 53.5, carbs: 77, fat: 6.3 });
  });

  it("reparte los ingredientes según las raciones asignadas", () => {
    const one = batchPortion(batch, 1);
    expect(one.map((x) => x.grams)).toEqual([150, 100]);
    expect(foodsTotals(one).kcal).toBe(598);
    expect(batchPortion(batch, 1.5)[0]!.grams).toBe(225);
  });

  it("cuenta las raciones que quedan en todas las semanas", () => {
    const slots = [{ batchId: "b1", servings: 1 }, { batchId: "b1", servings: 1.5 }, { batchId: "otro", servings: 2 }];
    expect(remainingServings(batch, slots)).toBe(1.5);
    expect(remainingServings(batch, [...slots, { batchId: "b1", servings: 3 }])).toBe(-1.5);
  });

  it("lee los alimentos guardados sin fiarse de su forma", () => {
    expect(parseFoods([{ name: "Pollo", grams: 100, kcal: 165, food_id: "x" }, { name: "" }, null, "texto"])).toEqual([
      { foodId: "x", name: "Pollo", grams: 100, kcal: 165, protein: 0, carbs: 0, fat: 0 },
    ]);
    expect(parseFoods(null)).toEqual([]);
  });
});

describe("ajustar la cantidad antes de anotar", () => {
  it("recalcula en proporción, quita los de 0 g y conserva los que no tienen gramos", () => {
    const list = [f("Pollo", 150, 248, 46.5, 0, 5.3), f("Arroz", 100, 350, 7, 77, 1), f("Salsa", 0, 50)];
    const out = withGrams(list, [75, 0, 20]);
    expect(out).toEqual([f("Pollo", 75, 124, 23.3, 0, 2.7), f("Salsa", 0, 50)]);
  });
});

describe("plan de la semana", () => {
  it("lista los días de lunes a domingo", () => {
    expect(weekDays("2026-12-09")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  });

  it("compara las kcal planificadas del día con el rango aceptable del tipo de objetivo", () => {
    const goals = { kcal: 2000, protein: 120, carbs: 200, fat: 70 };
    const slots = [slot("2026-12-07", "breakfast", 400), slot("2026-12-07", "lunch", 800), slot("2026-12-08", "lunch", 800)];
    const mon = plannedDay("2026-12-07", slots, goals);
    expect(mon.totals.kcal).toBe(1200);
    expect(mon.band).toEqual({ min: 1600, max: 2200 });
    expect(mon.kcalState).toBe("low");
    expect(plannedDay("2026-12-09", slots, goals).kcalState).toBeNull();
    expect(plannedDay("2026-12-07", [...slots, slot("2026-12-07", "dinner", 600)], goals).kcalState).toBe("in");
    expect(plannedDay("2026-12-07", slots, { ...goals, kcal: 1100, goalType: "deficit" }).kcalState).toBe("high");
  });

  it("copia la semana anterior solo en las tomas vacías", () => {
    const prev = [slot("2026-11-30", "lunch", 1), slot("2026-12-01", "dinner", 1)];
    const cur = [slot("2026-12-07", "lunch", 1)];
    expect(copyWeek(prev, cur).map((s) => `${s.day} ${s.meal}`)).toEqual(["2026-12-08 dinner"]);
  });
});

describe("Meal prep seguido: X de Y", () => {
  it("cuenta los días pasados y lo respondido hoy; no lo de hoy sin responder ni el futuro", () => {
    const today = "2026-12-09";
    const slots = [
      slot("2026-12-07", "lunch", 1, { status: "followed" }),
      slot("2026-12-07", "dinner", 1, { status: "skipped" }),
      slot("2026-12-08", "lunch", 1), // pasado sin responder: cuenta como no seguido
      slot("2026-12-09", "breakfast", 1, { status: "followed" }),
      slot("2026-12-09", "lunch", 1), // hoy sin responder: aún no cuenta
      slot("2026-12-10", "lunch", 1, { status: "followed" }), // futuro
    ];
    expect(prepAdherence(slots, today)).toEqual({ followed: 2, planned: 4 });
  });

  it("escribe las raciones", () => {
    expect(servingsLabel(1)).toBe("1 ración");
    expect(servingsLabel(1.5)).toBe("1,5 raciones");
  });
});
