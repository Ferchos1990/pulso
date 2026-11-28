import { describe, expect, it } from "vitest";
import { clientStatus, dayDiff, weightTrend, type ClientSignals } from "./pro-dashboard";

const ALL = { training: true, nutrition: true, body: true, activity: true };
const NONE = { training: false, nutrition: false, body: false, activity: false };

const base: ClientSignals = {
  today: "2026-11-28",
  shares: ALL,
  adherenceTarget: 80,
  adherence: { current: 90, last: 85, before: 82 },
  workouts: { current: 3, last: 4 },
  lastRecord: "2026-11-28",
  weights: [],
};

describe("dayDiff", () => {
  it("cuenta días enteros", () => {
    expect(dayDiff("2026-11-24", "2026-11-28")).toBe(4);
    expect(dayDiff("2026-03-28", "2026-03-30")).toBe(2); // cambio de hora
  });
});

describe("weightTrend", () => {
  it("lleva el cambio a una semana", () => {
    const t = weightTrend(
      [
        { date: "2026-11-14", weight: 80 },
        { date: "2026-11-28", weight: 78 },
      ],
      "2026-11-28",
    );
    expect(t?.weeklyKg).toBe(-1);
    expect(t?.weeklyPct).toBe(-1.3);
  });

  it("sin referencia de hace al menos una semana no hay tendencia", () => {
    expect(
      weightTrend(
        [
          { date: "2026-11-25", weight: 80 },
          { date: "2026-11-28", weight: 78 },
        ],
        "2026-11-28",
      ),
    ).toBeNull();
  });

  it("ignora registros antiguos (último de hace más de 14 días)", () => {
    expect(
      weightTrend(
        [
          { date: "2026-10-01", weight: 80 },
          { date: "2026-10-10", weight: 78 },
        ],
        "2026-11-28",
      ),
    ).toBeNull();
  });
});

describe("clientStatus", () => {
  it("verde si todo va bien", () => {
    const s = clientStatus(base);
    expect(s.light).toBe("green");
    expect(s.alerts).toEqual([]);
  });

  it("sin bloques compartidos: gris y sin alertas", () => {
    const s = clientStatus({ ...base, shares: NONE, adherence: null, workouts: null, weights: null, lastRecord: null });
    expect(s.light).toBe("none");
    expect(s.alerts).toEqual([]);
  });

  it("alerta con 4 días sin registrar, no con 3", () => {
    expect(clientStatus({ ...base, lastRecord: "2026-11-25" }).alerts).toEqual([]);
    const s = clientStatus({ ...base, lastRecord: "2026-11-24" });
    expect(s.light).toBe("red");
    expect(s.alerts.map((a) => a.kind)).toEqual(["inactive"]);
    expect(s.alerts[0]!.text).toBe("4 días sin registrar");
  });

  it("alerta si el cumplimiento está por debajo del objetivo dos semanas seguidas", () => {
    expect(clientStatus({ ...base, adherence: { current: 90, last: 70, before: 85 } }).alerts).toEqual([]);
    const s = clientStatus({ ...base, adherence: { current: 90, last: 70, before: 75 } });
    expect(s.alerts.map((a) => a.kind)).toEqual(["adherence"]);
  });

  it("usa el objetivo de cada cliente", () => {
    const s = clientStatus({ ...base, adherenceTarget: 70, adherence: { current: 75, last: 72, before: 71 } });
    expect(s.alerts).toEqual([]);
    expect(s.light).toBe("green");
  });

  it("alerta con bajada de peso > 1 % semanal", () => {
    const s = clientStatus({
      ...base,
      weights: [
        { date: "2026-11-21", weight: 80 },
        { date: "2026-11-28", weight: 79 },
      ],
    });
    expect(s.alerts.map((a) => a.kind)).toEqual(["weight_drop"]);
    expect(s.alerts[0]!.text).toBe("Baja de peso de 1,3 % a la semana");
    // Exactamente 1 % no avisa
    expect(
      clientStatus({
        ...base,
        weights: [
          { date: "2026-11-21", weight: 100 },
          { date: "2026-11-28", weight: 99 },
        ],
      }).alerts,
    ).toEqual([]);
  });

  it("ámbar si esta semana va por debajo del objetivo o lleva 2-3 días sin registrar", () => {
    expect(clientStatus({ ...base, adherence: { current: 60, last: 85, before: 85 } }).light).toBe("amber");
    expect(clientStatus({ ...base, lastRecord: "2026-11-26" }).light).toBe("amber");
  });
});
