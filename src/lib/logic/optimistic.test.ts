import { describe, expect, it } from "vitest";
import { applyDayChange, type DayState } from "./optimistic";

const E = { id: "a", meal: "lunch" as const, name: "Arroz", foodId: "f", grams: 100, kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 };
const base: DayState = { entries: [E], marks: { breakfast: "ok" } };

describe("cambios optimistas del día", () => {
  it("añade una entrada marcada como pendiente", () => {
    const s = applyDayChange(base, { t: "add", entry: { ...E, id: "tmp-1", name: "Pollo" } });
    expect(s.entries).toHaveLength(2);
    expect(s.entries[1]).toMatchObject({ id: "tmp-1", pending: true });
    expect(base.entries).toHaveLength(1); // no muta el estado anterior
  });

  it("edita y quita entradas por id", () => {
    expect(applyDayChange(base, { t: "update", entry: { ...E, grams: 200, kcal: 260 } }).entries[0]).toMatchObject({ kcal: 260, pending: true });
    expect(applyDayChange(base, { t: "remove", id: "a" }).entries).toEqual([]);
  });

  it("pone y quita la marca de una toma", () => {
    expect(applyDayChange(base, { t: "mark", meal: "dinner", mark: "free" }).marks).toEqual({ breakfast: "ok", dinner: "free" });
    expect(applyDayChange(base, { t: "mark", meal: "breakfast", mark: null }).marks).toEqual({});
  });
});
