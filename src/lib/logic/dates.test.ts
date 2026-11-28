import { describe, expect, it } from "vitest";
import { formatDayLong, formatDayShort, isoToMadrid, madridToday, madridToIso } from "./dates";

describe("fechas en hora de Madrid", () => {
  it("invierno (UTC+1)", () => {
    expect(madridToIso("2026-11-28", "18:30")).toBe("2026-11-28T17:30:00.000Z");
  });
  it("verano (UTC+2)", () => {
    expect(madridToIso("2026-07-15", "08:00")).toBe("2026-07-15T06:00:00.000Z");
  });
  it("fechas u horas inválidas", () => {
    expect(madridToIso("2026-02-30", "10:00")).toBeNull();
    expect(madridToIso("hoy", "10:00")).toBeNull();
    expect(madridToIso("2026-02-10", "25:00")).toBeNull();
  });
  it("ida y vuelta", () => {
    expect(isoToMadrid("2026-11-28T17:30:00.000Z")).toEqual({ date: "2026-11-28", time: "18:30" });
  });
  it("cerca de medianoche cuenta el día de Madrid", () => {
    expect(madridToday(new Date("2026-11-28T23:30:00Z"))).toBe("2026-11-29");
  });
  it("formatos en español", () => {
    expect(formatDayShort("2026-11-28T17:30:00Z")).toBe("28 nov");
    expect(formatDayLong("2026-11-28T17:30:00Z")).toBe("sábado, 28 de noviembre · 18:30");
  });
});
