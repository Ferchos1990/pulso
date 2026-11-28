import { afterEach, describe, expect, it, vi } from "vitest";
import { emailConfirmationEnabled, isOn, passwordRecoveryEnabled } from "./features";

afterEach(() => vi.unstubAllEnvs());

describe("interruptores de acceso por email", () => {
  it("están apagados si la variable no existe o tiene otro valor", () => {
    vi.stubEnv("AUTH_PASSWORD_RECOVERY", undefined);
    vi.stubEnv("AUTH_EMAIL_CONFIRMATION", "off");
    expect(passwordRecoveryEnabled()).toBe(false);
    expect(emailConfirmationEnabled()).toBe(false);
    expect(isOn("")).toBe(false);
    expect(isOn("no")).toBe(false);
  });

  it("se encienden con on/true/1", () => {
    vi.stubEnv("AUTH_PASSWORD_RECOVERY", "on");
    vi.stubEnv("AUTH_EMAIL_CONFIRMATION", " TRUE ");
    expect(passwordRecoveryEnabled()).toBe(true);
    expect(emailConfirmationEnabled()).toBe(true);
    expect(isOn("1")).toBe(true);
  });
});
