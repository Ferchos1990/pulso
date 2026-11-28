import { describe, expect, it } from "vitest";
import { decideRoute } from "./routes";

describe("decideRoute", () => {
  it("sin sesión, las pantallas de la app llevan a /login", () => {
    for (const path of ["/", "/hoy", "/entrenar", "/ajustes", "/nueva-contrasena", "/pro/clientes"]) {
      expect(decideRoute(path, false)).toEqual({ redirect: "/login" });
    }
  });

  it("sin sesión, las pantallas públicas se ven", () => {
    for (const path of ["/login", "/registro", "/recuperar", "/auth/confirm", "/legal/privacidad", "/legal/cookies", "/manifest.webmanifest", "/offline", "/sw.js"]) {
      expect(decideRoute(path, false)).toEqual({ redirect: null });
    }
  });

  it("con sesión, login y registro llevan a /hoy", () => {
    expect(decideRoute("/login", true)).toEqual({ redirect: "/hoy" });
    expect(decideRoute("/registro", true)).toEqual({ redirect: "/hoy" });
  });

  it("con sesión, la app y la confirmación de email se ven", () => {
    expect(decideRoute("/hoy", true)).toEqual({ redirect: null });
    expect(decideRoute("/auth/confirm", true)).toEqual({ redirect: null });
    expect(decideRoute("/nueva-contrasena", true)).toEqual({ redirect: null });
  });

  it("no confunde rutas con prefijos parecidos", () => {
    expect(decideRoute("/loginx", false)).toEqual({ redirect: "/login" });
    expect(decideRoute("/legales", false)).toEqual({ redirect: "/login" });
  });
});
