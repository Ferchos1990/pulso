import { describe, expect, it } from "vitest";
import type { BodyEntry } from "./body";
import {
  changesSince,
  entriesSince,
  lastProDate,
  monthsBefore,
  parseSinceChoice,
  periodsSince,
  serializeSinceChoice,
  sinceDate,
} from "./body-since";

const entry = (date: string, v: Partial<BodyEntry> = {}): BodyEntry => ({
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

const today = "2026-12-06";
const entries = [
  entry("2026-08-01", { weight: 82, waist: 90 }),
  entry("2026-10-10", { weight: 80, waist: 88, byPro: true }),
  entry("2026-11-20", { weight: 79 }),
  entry("2026-12-01", { weight: 78.5, waist: 86 }),
];

describe("Cuerpo · fecha de corte (tanda 5)", () => {
  it("mismo día meses antes, ajustando a fin de mes", () => {
    expect(monthsBefore("2026-12-06", 1)).toBe("2026-11-06");
    expect(monthsBefore("2026-12-06", 3)).toBe("2026-09-06");
    expect(monthsBefore("2026-03-31", 1)).toBe("2026-02-28");
    expect(monthsBefore("2026-01-15", 1)).toBe("2025-12-15");
  });

  it("última medición del entrenador", () => {
    expect(lastProDate(entries)).toBe("2026-10-10");
    expect(lastProDate(entries.filter((e) => !e.byPro))).toBeNull();
  });

  it("fecha de inicio según la elección", () => {
    expect(sinceDate({ kind: "pro" }, entries, today)).toBe("2026-10-10");
    expect(sinceDate({ kind: "month" }, entries, today)).toBe("2026-11-06");
    expect(sinceDate({ kind: "3months" }, entries, today)).toBe("2026-09-06");
    expect(sinceDate({ kind: "all" }, entries, today)).toBeNull();
    expect(sinceDate({ kind: "date", date: "2026-11-01" }, entries, today)).toBe("2026-11-01");
    // Fechas futuras o inválidas: todo.
    expect(sinceDate({ kind: "date", date: "2027-01-01" }, entries, today)).toBeNull();
    expect(sinceDate({ kind: "date", date: "2026-02-30" }, entries, today)).toBeNull();
  });

  it("filtra los registros desde la fecha (incluida)", () => {
    expect(entriesSince(entries, "2026-10-10").map((e) => e.date)).toEqual(["2026-10-10", "2026-11-20", "2026-12-01"]);
    expect(entriesSince(entries, null)).toHaveLength(4);
  });

  it("las variaciones se calculan desde la fecha de corte", () => {
    const all = changesSince(entries);
    expect(all.find((c) => c.key === "weight")?.change).toBe(-3.5);
    const since = changesSince(entriesSince(entries, "2026-10-10"));
    expect(since.find((c) => c.key === "weight")).toMatchObject({ change: -1.5, first: { date: "2026-10-10", value: 80 } });
    expect(since.find((c) => c.key === "waist")?.change).toBe(-2);
    // Una sola medida en el rango: sin variación.
    expect(changesSince(entriesSince(entries, "2026-11-25"))).toEqual([]);
  });

  it("periodos de los gráficos desde la fecha", () => {
    expect(periodsSince("month", null, today)).toHaveLength(12);
    const months = periodsSince("month", "2026-10-10", today);
    expect(months.map((p) => p.from)).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    const weeks = periodsSince("week", "2026-11-20", today);
    expect(weeks[0]!.from).toBe("2026-11-16");
    expect(weeks.at(-1)!.from).toBe("2026-11-30");
    expect(periodsSince("month", "2010-01-01", today)).toHaveLength(60);
  });

  it("guarda y lee la elección", () => {
    expect(parseSinceChoice("3months")).toEqual({ kind: "3months" });
    expect(parseSinceChoice("date:2026-11-01")).toEqual({ kind: "date", date: "2026-11-01" });
    expect(parseSinceChoice("date:basura")).toEqual({ kind: "all" });
    expect(parseSinceChoice(null)).toEqual({ kind: "all" });
    expect(serializeSinceChoice({ kind: "date", date: "2026-11-01" })).toBe("date:2026-11-01");
  });
});
