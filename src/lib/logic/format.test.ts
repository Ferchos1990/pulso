import { describe, expect, it } from "vitest";
import { formatNumber } from "./format";

describe("formatNumber", () => {
  it("usa coma decimal (es-ES)", () => {
    expect(formatNumber(72.5)).toBe("72,5");
  });

  it("redondea a un decimal", () => {
    expect(formatNumber(80.26)).toBe("80,3");
  });

  it("usa punto de miles en cifras grandes", () => {
    expect(formatNumber(12500)).toBe("12.500");
  });
});
