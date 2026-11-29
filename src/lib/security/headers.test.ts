import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, PERMISSIONS_POLICY, securityHeaders } from "./headers";

const SUPABASE = "https://abcd.supabase.co";

function directive(csp: string, name: string) {
  return csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
}

describe("contentSecurityPolicy", () => {
  const csp = contentSecurityPolicy({ supabaseUrl: SUPABASE, dev: false });

  it("permite Supabase (HTTPS y websockets) y las teselas del mapa", () => {
    const connect = directive(csp, "connect-src");
    expect(connect).toContain("https://abcd.supabase.co");
    expect(connect).toContain("wss://abcd.supabase.co");
    expect(connect).toContain("https://tiles.openfreemap.org");
    expect(directive(csp, "img-src")).toContain("https://tiles.openfreemap.org");
  });

  it("permite el worker del mapa y el service worker", () => {
    expect(directive(csp, "worker-src")).toBe("worker-src 'self' blob:");
  });

  it("impide que otra web meta Pulso en un iframe y no permite eval en producción", () => {
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "script-src")).not.toContain("unsafe-eval");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("en desarrollo permite eval y websockets de la recarga en caliente", () => {
    const dev = contentSecurityPolicy({ supabaseUrl: SUPABASE, dev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });

  it("sin URL de Supabase admite cualquier proyecto *.supabase.co", () => {
    expect(directive(contentSecurityPolicy({ dev: false }), "connect-src")).toContain("https://*.supabase.co");
  });
});

describe("securityHeaders", () => {
  it("incluye las cabeceras exigidas en docs/04", () => {
    const keys = securityHeaders({ supabaseUrl: SUPABASE, dev: false }).map((h) => h.key);
    expect(keys).toEqual(
      expect.arrayContaining(["Content-Security-Policy", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]),
    );
  });

  it("la geolocalización y la cámara (escáner) solo están permitidas para Pulso; el micrófono, para nadie", () => {
    expect(PERMISSIONS_POLICY).toContain("geolocation=(self)");
    expect(PERMISSIONS_POLICY).toContain("camera=(self)");
    expect(PERMISSIONS_POLICY).toContain("microphone=()");
  });
});
