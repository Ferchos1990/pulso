import { describe, expect, it } from "vitest";
import {
  NO_PERMISSIONS,
  PERMISSION_KEYS,
  consentEventLabel,
  formatInviteCode,
  invitationMessage,
  invitationStatus,
  isInviteCode,
  normalizeInviteCode,
  permissionChanges,
  permissionsSummary,
  pickPermissions,
  proKindLabel,
  rpcErrorMessage,
} from "./linking";

describe("permisos", () => {
  it("todos apagados por defecto", () => {
    expect(PERMISSION_KEYS).toHaveLength(6);
    expect(Object.values(NO_PERMISSIONS).every((v) => v === false)).toBe(true);
    expect(pickPermissions({})).toEqual(NO_PERMISSIONS);
  });

  it("solo se activa lo que es exactamente true", () => {
    const p = pickPermissions({ share_body: true, share_training: null, share_nutrition: false });
    expect(p.share_body).toBe(true);
    expect(p.share_training).toBe(false);
  });

  it("envía solo los cambios", () => {
    const before = { ...NO_PERMISSIONS, share_body: true };
    const after = { ...NO_PERMISSIONS, share_nutrition: true };
    expect(permissionChanges(before, after)).toEqual({ share_body: false, share_nutrition: true });
    expect(permissionChanges(before, before)).toEqual({});
  });

  it("resume lo compartido", () => {
    expect(permissionsSummary(NO_PERMISSIONS)).toBe("Aún no compartes nada");
    expect(permissionsSummary({ ...NO_PERMISSIONS, share_body: true, can_assign_training: true })).toBe(
      "Cuerpo · Asigna rutinas",
    );
  });

  it("describe el historial de consentimiento", () => {
    expect(consentEventLabel("share_body", true)).toBe("Cuerpo: activado");
    expect(consentEventLabel("share_nutrition", false)).toBe("Nutrición: retirado");
    expect(consentEventLabel("all", false)).toMatch(/Vínculo terminado/);
  });

  it("etiqueta el tipo de profesional", () => {
    expect(proKindLabel("dietitian")).toBe("Dietista-nutricionista");
    expect(proKindLabel(null)).toBe("Profesional");
  });
});

describe("invitaciones", () => {
  const now = new Date("2026-11-28T10:00:00Z");

  it("calcula el estado", () => {
    expect(invitationStatus({ used_at: null, expires_at: "2026-12-01T00:00:00Z" }, now)).toBe("pending");
    expect(invitationStatus({ used_at: null, expires_at: "2026-11-27T00:00:00Z" }, now)).toBe("expired");
    expect(invitationStatus({ used_at: "2026-11-20T00:00:00Z", expires_at: "2026-11-27T00:00:00Z" }, now)).toBe(
      "used",
    );
  });

  it("normaliza y valida el código", () => {
    expect(normalizeInviteCode(" ab12-cd 34 ")).toBe("AB12CD34");
    expect(isInviteCode("AB12CD34")).toBe(true);
    expect(isInviteCode("AB12CD3")).toBe(false);
    expect(isInviteCode("ZZ12CD34")).toBe(false);
    expect(formatInviteCode("AB12CD34")).toBe("AB12 CD34");
  });

  it("prepara el mensaje para compartir", () => {
    const msg = invitationMessage("Laura", "AB12CD34", "https://pulso.app");
    expect(msg).toContain("AB12CD34");
    expect(msg).toContain("Mis profesionales");
    expect(msg).toContain("14 días");
  });
});

describe("errores de las RPC", () => {
  it("traduce los códigos conocidos y usa el mensaje por defecto para el resto", () => {
    expect(rpcErrorMessage({ message: "invalid_code" }, "x")).toMatch(/no es válido/);
    expect(rpcErrorMessage({ message: "already_linked" }, "x")).toMatch(/Ya estás vinculado/);
    expect(rpcErrorMessage({ message: "algo raro" }, "Por defecto")).toBe("Por defecto");
    expect(rpcErrorMessage(null, "Por defecto")).toBe("Por defecto");
  });
});
