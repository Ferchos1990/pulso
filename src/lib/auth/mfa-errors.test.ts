import { describe, expect, it } from "vitest";
import { isWrongCode, mfaErrorCode, mfaErrorMessage, uniqueFactorName } from "./mfa-errors";

describe("errores de MFA", () => {
  it("usa el código de Supabase, el HTTP o la red", () => {
    expect(mfaErrorCode({ code: "mfa_factor_name_conflict", status: 422 })).toBe("mfa_factor_name_conflict");
    expect(mfaErrorCode({ status: 500 })).toBe("http_500");
    expect(mfaErrorCode({ name: "AuthRetryableFetchError", status: 0 })).toBe("network");
    expect(mfaErrorCode({})).toBe("unknown");
  });

  it("explica en español la causa concreta e incluye el código técnico", () => {
    expect(mfaErrorMessage({ code: "mfa_totp_enroll_not_enabled" }, "enroll")).toMatch(/no está activada.*mfa_totp_enroll_not_enabled/);
    expect(mfaErrorMessage({ code: "too_many_enrolled_mfa_factors" }, "enroll")).toMatch(/demasiadas altas/);
    expect(mfaErrorMessage({ status: 401 }, "enroll")).toMatch(/sesión ha caducado.*http_401/);
    expect(mfaErrorMessage({ status: 503 }, "enroll")).toMatch(/preparar la app.*http_503/);
    expect(mfaErrorMessage({ status: 503 }, "verify")).toMatch(/comprobar el código/);
  });

  it("distingue un código mal escrito", () => {
    expect(isWrongCode({ code: "mfa_verification_failed" })).toBe(true);
    expect(isWrongCode({ code: "mfa_verification_failed" }) && mfaErrorMessage({ code: "mfa_verification_failed" }, "verify")).not.toMatch(/código:/);
    expect(isWrongCode({ status: 500 })).toBe(false);
  });

  it("genera nombres de factor distintos aunque sea el mismo minuto", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    expect(uniqueFactorName(now, "abcdef123456")).toBe("Pulso 2026-11-29 abcdef12");
    expect(uniqueFactorName(now, "a")).not.toBe(uniqueFactorName(now, "b"));
  });
});
