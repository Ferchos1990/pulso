import { describe, expect, it } from "vitest";
import { adjustedMeals, adjustedTarget, evaluateDay, kcalBand, type DayData, type Goals } from "./nutrition";

const goals: Goals = { kcal: 2000, protein: 100, carbs: 200, fat: 70, goalType: "maintenance" };

/** Día completo con `kcal` repartidas 20/40/40 y proteína suficiente. */
function full(kcal: number): DayData {
  return {
    entries: [
      { meal: "breakfast", kcal: kcal * 0.2, protein: 25, carbs: 0, fat: 0 },
      { meal: "lunch", kcal: kcal * 0.4, protein: 40, carbs: 0, fat: 0 },
      { meal: "dinner", kcal: kcal * 0.4, protein: 40, carbs: 0, fat: 0 },
    ],
    marks: {},
  };
}

// Miércoles 9 de diciembre de 2026: la semana empezó el lunes 7; quedan 5 días (hoy incluido).
const today = "2026-12-09";

describe("Rango aceptable (tanda 6)", () => {
  it("usa los márgenes del tipo de objetivo para el día y la toma", () => {
    expect(kcalBand(2000, "maintenance", "day")).toEqual({ min: 1600, max: 2200 });
    expect(kcalBand(2000, "deficit", "day")).toEqual({ min: 1500, max: 2100 });
    expect(kcalBand(2000, "surplus", "day")).toEqual({ min: 1900, max: 2400 });
    expect(kcalBand(800, "maintenance", "meal")).toEqual({ min: 560, max: 920 });
  });
});

describe("Objetivo ajustado (tanda 6)", () => {
  it("sin días pasados completos es igual al objetivo fijo", () => {
    const a = adjustedTarget({ today, data: {}, goals });
    expect(a.kcal).toBe(2000);
    expect(a.binding).toBeNull();
    expect(a.warning).toBeNull();
  });

  it("reparte el exceso de la semana entre los días que faltan y usa el más restrictivo", () => {
    const data = { "2026-12-07": full(2400), "2026-12-08": full(2400) };
    const a = adjustedTarget({ today, data, goals });
    // Semana: 2000 − 800 / 5 = 1840. Mes: 2000 − 800 / 23 ≈ 1965. Manda la semana.
    expect(a.week.perDay).toBe(1840);
    expect(Math.round(a.month.perDay)).toBe(1965);
    expect(a.kcal).toBe(1840);
    expect(a.binding).toBe("week");
    expect(a.warning).toBeNull();
  });

  it("los días incompletos o sin registros no cuentan", () => {
    const partial: DayData = { entries: [{ meal: "breakfast", kcal: 3000, protein: 10, carbs: 0, fat: 0 }], marks: {} };
    expect(adjustedTarget({ today, data: { "2026-12-07": partial }, goals }).kcal).toBe(2000);
  });

  it("los días del mes anteriores a la semana mandan si el mes es más estricto", () => {
    const data: Record<string, DayData> = {};
    for (const d of ["01", "02", "03", "04", "05", "06"]) data[`2026-12-${d}`] = full(2800);
    const a = adjustedTarget({ today, data, goals });
    // Mes: 2000 − 4800 / 23 ≈ 1791; semana sin días pasados: 2000.
    expect(a.binding).toBe("month");
    expect(a.kcal).toBe(1791);
  });

  it("nunca baja del mínimo seguro y avisa", () => {
    const data = { "2026-12-07": full(4000), "2026-12-08": full(4000) };
    const a = adjustedTarget({ today, data, goals });
    expect(a.kcal).toBe(1600); // 80 % en mantenimiento
    expect(a.warning).toBe("Esta semana no llegas al objetivo sin bajar del mínimo; repártelo en la siguiente.");
    const def = adjustedTarget({ today, data, goals: { ...goals, goalType: "deficit" } });
    expect(def.kcal).toBe(1500); // 75 % en déficit
  });

  it("nunca sube del máximo del rango del día y avisa si no se puede recuperar", () => {
    const surplus: Goals = { ...goals, goalType: "surplus" };
    // Superávit: con 500 kcal el día no cumple pero está completo. Todo el mes así.
    const data: Record<string, DayData> = {};
    for (const d of ["01", "02", "03", "04", "05", "06", "07", "08"]) data[`2026-12-${d}`] = full(500);
    const a = adjustedTarget({ today, data, goals: surplus });
    expect(a.kcal).toBe(2400); // 120 %
    expect(a.warning).toBe("Este mes no recuperas lo que falta sin pasar del máximo del día; repártelo en el siguiente.");
  });

  it("reparte lo que queda de hoy entre las tomas que faltan según el plan", () => {
    const day = evaluateDay({ entries: [{ meal: "breakfast", kcal: 300, protein: 20, carbs: 0, fat: 0 }], marks: {} }, goals);
    const r = adjustedMeals({ kcal: 1840 }, day);
    expect(r.left).toBe(1540);
    expect(r.meals).toEqual({ lunch: 770, dinner: 770 });
    const marked = evaluateDay({ entries: [], marks: { breakfast: "fast" } }, goals);
    expect(adjustedMeals({ kcal: 2000 }, marked).meals).toEqual({ lunch: 1000, dinner: 1000 });
  });

  it("si ya se ha llegado, no queda nada por repartir", () => {
    const day = evaluateDay({ entries: [{ meal: "breakfast", kcal: 2500, protein: 20, carbs: 0, fat: 0 }], marks: {} }, goals);
    expect(adjustedMeals({ kcal: 1840 }, day)).toEqual({ left: 0, meals: { lunch: 0, dinner: 0 } });
  });
});
