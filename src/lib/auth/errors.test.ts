import { describe, expect, it } from "vitest";
import { authErrorMessage, GENERIC_ERROR } from "./errors";

describe("authErrorMessage", () => {
  it("traduce los códigos conocidos", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe("Email o contraseña incorrectos.");
  });

  it("usa un mensaje genérico (sin detalles técnicos) para el resto", () => {
    expect(authErrorMessage({ code: "unexpected_failure" })).toBe(GENERIC_ERROR);
    expect(authErrorMessage({})).toBe(GENERIC_ERROR);
    expect(authErrorMessage(null)).toBe(GENERIC_ERROR);
  });
});
