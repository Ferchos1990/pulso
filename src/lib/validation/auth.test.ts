import { describe, expect, it } from "vitest";
import {
  deleteAccountSchema,
  fieldErrors,
  newPasswordSchema,
  safeNextPath,
  signInSchema,
  signUpSchema,
  updateProfileSchema,
} from "./auth";

const validSignUp = {
  displayName: "Ana",
  email: "Ana@Example.com ",
  password: "contraseña10",
  adult: "on",
  terms: "on",
};

describe("signUpSchema", () => {
  it("acepta un registro válido y normaliza el email", () => {
    const r = signUpSchema.safeParse(validSignUp);
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("ana@example.com");
  });

  it("exige al menos 10 caracteres de contraseña", () => {
    const r = signUpSchema.safeParse({ ...validSignUp, password: "123456789" });
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!).password).toBe("La contraseña debe tener al menos 10 caracteres.");
  });

  it("acepta exactamente 10 caracteres", () => {
    expect(signUpSchema.safeParse({ ...validSignUp, password: "1234567890" }).success).toBe(true);
  });

  it("exige la casilla de mayor de 18 años", () => {
    const { adult: _omit, ...withoutAdult } = validSignUp;
    void _omit;
    const r = signUpSchema.safeParse(withoutAdult);
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!).adult).toBe("Debes confirmar que eres mayor de 18 años.");
  });

  it("exige aceptar las condiciones y la política de privacidad", () => {
    const { terms: _omit, ...withoutTerms } = validSignUp;
    void _omit;
    const r = signUpSchema.safeParse(withoutTerms);
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!).terms).toBe("Debes aceptar las condiciones de uso y la política de privacidad.");
  });

  it("rechaza emails no válidos y nombres vacíos", () => {
    const r = signUpSchema.safeParse({ ...validSignUp, email: "ana", displayName: "   " });
    expect(r.success).toBe(false);
    const errors = fieldErrors(r.error!);
    expect(errors.email).toBe("Ese email no parece válido.");
    expect(errors.displayName).toBe("Escribe tu nombre.");
  });
});

describe("signInSchema", () => {
  it("no aplica el mínimo de longitud al iniciar sesión (cuentas antiguas)", () => {
    expect(signInSchema.safeParse({ email: "a@b.es", password: "x" }).success).toBe(true);
  });
});

describe("newPasswordSchema", () => {
  it("exige que las dos contraseñas coincidan", () => {
    const r = newPasswordSchema.safeParse({ password: "contraseña10", confirm: "otra-cosa-10" });
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!).confirm).toBe("Las contraseñas no coinciden.");
  });
});

describe("updateProfileSchema", () => {
  it("recorta espacios y limita a 60 caracteres", () => {
    expect(updateProfileSchema.parse({ displayName: "  Fer  " }).displayName).toBe("Fer");
    expect(updateProfileSchema.safeParse({ displayName: "x".repeat(61) }).success).toBe(false);
  });
});

describe("deleteAccountSchema", () => {
  it("solo acepta BORRAR exacto", () => {
    expect(deleteAccountSchema.safeParse({ confirm: "BORRAR" }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ confirm: "borrar" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ confirm: " BORRAR" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("permite rutas internas", () => {
    expect(safeNextPath("/ajustes")).toBe("/ajustes");
  });

  it("bloquea redirecciones a otros dominios", () => {
    expect(safeNextPath("//evil.com")).toBe("/hoy");
    expect(safeNextPath("/\\evil.com")).toBe("/hoy");
    expect(safeNextPath("https://evil.com")).toBe("/hoy");
    expect(safeNextPath(null)).toBe("/hoy");
  });
});
