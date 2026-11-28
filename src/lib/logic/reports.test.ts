import { describe, expect, it } from "vitest";
import { lastPeriods, periodIndex } from "./periods";
import {
  activeDays,
  deltaLabel,
  monthCounts,
  monthGrid,
  parseMonthParam,
  periodActivityStats,
  rangeTotals,
  type ActivityLite,
  type WorkoutLite,
} from "./reports";

const w = (id: string, startedAt: string, min = 60, vol = 1000): WorkoutLite => ({
  id,
  name: "Pierna",
  startedAt,
  durationSeconds: min * 60,
  volume: vol,
});
const a = (id: string, startedAt: string, sport = "run", km = 5, min = 30): ActivityLite => ({
  id,
  sport,
  startedAt,
  durationSeconds: min * 60,
  distanceM: km * 1000,
});

describe("lastPeriods", () => {
  it("semanas empiezan en lunes", () => {
    const ps = lastPeriods("week", 2, "2026-11-28");
    expect(ps.map((p) => [p.from, p.to])).toEqual([
      ["2026-11-16", "2026-11-23"],
      ["2026-11-23", "2026-11-30"],
    ]);
    expect(ps[1]!.label).toBe("23/11");
  });
  it("meses atraviesan el cambio de año", () => {
    const ps = lastPeriods("month", 12, "2026-02-10");
    expect(ps[0]!.from).toBe("2025-03-01");
    expect(ps[11]).toMatchObject({ from: "2026-02-01", to: "2026-03-01", label: "feb" });
    expect(periodIndex(ps, "2025-12-31")).toBe(9);
  });
});

describe("semana y calendario", () => {
  // 23/11 00:30 en Madrid es 22/11 23:30 UTC: cuenta como lunes 23
  const ws = [w("w1", "2026-11-22T23:30:00Z"), w("w2", "2026-11-20T10:00:00Z")];
  const as = [a("a1", "2026-11-24T08:00:00Z"), a("a2", "2026-11-24T18:00:00Z", "bike", 20, 60)];
  it("totales de la semana en hora de Madrid", () => {
    expect(rangeTotals(ws, as, "2026-11-23", "2026-11-30")).toEqual({ workouts: 1, km: 25, minutes: 60 + 30 + 60 });
  });
  it("días activos con lo hecho", () => {
    const d = activeDays(ws, as);
    expect(d["2026-11-23"]!.workouts).toHaveLength(1);
    expect(d["2026-11-24"]!.activities.map((x) => x.id)).toEqual(["a1", "a2"]);
  });
  it("rejilla del mes con lunes primero", () => {
    const g = monthGrid("2026-11-28");
    expect(g.month).toBe("2026-11-01");
    expect(g.leading).toBe(6); // 1/11/2026 es domingo
    expect(g.days).toHaveLength(30);
    expect(monthCounts(g, activeDays(ws, as))).toEqual({ activeDays: 3, gym: 2, other: 2 });
  });
  it("parámetro de mes", () => {
    expect(parseMonthParam("2026-02")).toBe("2026-02-01");
    expect(parseMonthParam("2026-13")).toBeNull();
    expect(parseMonthParam(undefined)).toBeNull();
  });
});

describe("periodActivityStats", () => {
  it("sesiones, horas, km, volumen y deportes", () => {
    const ps = lastPeriods("week", 2, "2026-11-28");
    const st = periodActivityStats(
      ps,
      [w("w1", "2026-11-23T10:00:00Z", 60, 5000), w("w2", "2026-11-17T10:00:00Z", 45, 3000)],
      [a("a1", "2026-11-24T08:00:00Z"), a("a2", "2026-11-25T08:00:00Z"), a("a3", "2026-11-25T18:00:00Z", "padel", 0, 90)],
    );
    expect(st[0]).toMatchObject({ gym: 1, other: 0, activeDays: 1, gymMinutes: 45, volume: 3000 });
    expect(st[1]).toMatchObject({ gym: 1, other: 3, activeDays: 3, otherMinutes: 150, km: 10, volume: 5000 });
    expect(st[1]!.sports).toEqual([
      { sport: "run", sessions: 2, minutes: 60, km: 10 },
      { sport: "padel", sessions: 1, minutes: 90, km: 0 },
    ]);
  });
  it("diferencia frente al periodo anterior", () => {
    expect(deltaLabel(3, 1)).toEqual({ text: "+2", sign: 1 });
    expect(deltaLabel(1, 2.5, 1)).toEqual({ text: "−1,5", sign: -1 });
    expect(deltaLabel(2, 2)).toEqual({ text: "Igual", sign: 0 });
  });
});
