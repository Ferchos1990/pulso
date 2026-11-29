import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security/headers";

const dev = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Caché de pantallas en el navegador: volver a una pestaña ya vista es inmediato.
    // Cada server action que guarda datos invalida esta caché (revalidatePath/refresh),
    // así que lo que cambia el propio usuario se ve al momento.
    staleTimes: { dynamic: 300, static: 600 },
    // Recorridos GPS largos (hasta 15 000 puntos) caben de sobra en 2 MB.
    serverActions: { bodySizeLimit: "2mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Tanda 4: la pestaña Informes desaparece. Sus relaciones están en Hoy (resumen semanal) y
    // los informes de cada tema siguen dentro de su pestaña.
    return [{ source: "/informes", destination: "/hoy", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev }),
      },
      {
        // El navegador debe comprobar siempre si hay un service worker nuevo.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
