import { describe, expect, it } from "vitest";
import {
  checkinDue,
  checkinReminder,
  followTable,
  measureSeries,
  measureTrend,
  measureValue,
  periodAverages,
  skinfoldSum,
  weightSummary,
  type BodyEntry,
} from "./body";
import { lastPeriods } from "./periods";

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

describe("skinfoldSum", () => {
  it("suma los pliegues registrados", () => {
    expect(skinfoldSum({ triceps: 10.2, subscapular: 12.1, abdominal: 20 })).toBe(42.3);
  });
  it("sin pliegues → null", () => {
    expect(skinfoldSum({})).toBeNull();
    expect(skinfoldSum({ triceps: 0 })).toBeNull();
  });
});

describe("weightSummary", () => {
  const today = "2026-11-28";
  const es = [
    entry("2026-10-20", { weight: 82 }),
    entry("2026-10-29", { weight: 81 }),
    entry("2026-11-20", { weight: 80.4 }),
    entry("2026-11-21", { fat: 18 }),
    entry("2026-11-27", { weight: 79.9 }),
  ];
  it("último peso y variación a 7 y 30 días", () => {
    expect(weightSummary(es, today)).toEqual({
      last: { date: "2026-11-27", weight: 79.9 },
      change7: -0.5, // frente al 20/11 (≤ 21/11)
      change30: -1.1, // frente al 29/10 (≤ 29/10)
    });
  });
  it("sin registro antiguo → null", () => {
    expect(weightSummary([entry("2026-11-27", { weight: 80 })], today)).toEqual({
      last: { date: "2026-11-27", weight: 80 },
      change7: null,
      change30: null,
    });
  });
  it("sin pesos", () => expect(weightSummary([], today).last).toBeNull());
});

describe("checkinDue (recordatorios)", () => {
  // 28/11/2026 es sábado: lunes = 23/11
  it("semanal: toca si el último es anterior al lunes", () => {
    expect(checkinDue("weekly", "2026-11-22", "2026-11-28")).toBe(true);
    expect(checkinDue("weekly", "2026-11-23", "2026-11-28")).toBe(false);
  });
  it("mensual: toca si el último es anterior al día 1", () => {
    expect(checkinDue("monthly", "2026-10-31", "2026-11-28")).toBe(true);
    expect(checkinDue("monthly", "2026-11-01", "2026-11-28")).toBe(false);
  });
  it("sin registros toca; sin aviso nunca", () => {
    expect(checkinDue("weekly", null, "2026-11-28")).toBe(true);
    expect(checkinDue("off", null, "2026-11-28")).toBe(false);
  });
  it("cambio de mes: el 1 ya pide la medida mensual", () => {
    expect(checkinDue("monthly", "2026-11-30", "2026-12-01")).toBe(true);
  });
});

describe("checkinReminder", () => {
  const today = "2026-11-28";
  it("peso y medidas independientes", () => {
    const es = [entry("2026-11-24", { weight: 80 }), entry("2026-10-10", { waist: 85 })];
    expect(checkinReminder(es, "weekly", "monthly", today)?.mode).toBe("measures");
    expect(checkinReminder(es, "weekly", "off", today)).toBeNull();
    expect(checkinReminder([], "weekly", "monthly", today)?.mode).toBe("all");
    expect(checkinReminder([entry("2026-11-02", { fat: 15 })], "weekly", "monthly", today)?.mode).toBe("weight");
  });
  it("la suma de pliegues cuenta como medida", () => {
    const es = [entry("2026-11-24", { weight: 80, sum: 60, skinfolds: { triceps: 60 } })];
    expect(checkinReminder(es, "weekly", "monthly", today)).toBeNull();
  });
});

describe("evolución", () => {
  const es = [
    entry("2026-11-02", { weight: 81, skinfolds: { triceps: 11 } }),
    entry("2026-11-04", { weight: 80 }),
    entry("2026-11-24", { weight: 79, waist: 84 }),
    entry("2026-10-05", { weight: 82 }),
  ];
  const months = lastPeriods("month", 3, "2026-11-28");
  it("medias por periodo", () => {
    expect(periodAverages(es, months, "weight")).toEqual([null, 82, 80]);
    expect(periodAverages(es, months, "triceps")).toEqual([null, null, 11]);
  });
  it("serie por registro ordenada y valores de pliegues", () => {
    expect(measureSeries(es, "weight").map((x) => x.value)).toEqual([82, 81, 80, 79]);
    expect(measureValue(es[0]!, "triceps")).toBe(11);
    expect(measureValue(es[1]!, "waist")).toBeNull();
  });
  it("tendencia", () => {
    expect(measureTrend(es, "weight")).toMatchObject({ change: -3, count: 4 });
    expect(measureTrend(es, "hip")).toBeNull();
  });
  it("tabla de seguimiento con variación frente al periodo anterior", () => {
    const rows = followTable(es, months);
    expect(rows.map((r) => r.period.from)).toEqual(["2026-11-01", "2026-10-01"]);
    expect(rows[0]!.values).toEqual({ weight: 80, waist: 84 });
    expect(rows[0]!.weightChange).toBe(-2);
    expect(rows[1]!.weightChange).toBeNull();
  });
});
