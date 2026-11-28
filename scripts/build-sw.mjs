// Compila el service worker (src/sw/sw.ts) a public/sw.js con esbuild.
// Se ejecuta antes de `next dev` y de `next build` (ver package.json).
import { execSync } from "node:child_process";
import { build } from "esbuild";

function version() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 12);
  try {
    return execSync("git rev-parse --short=12 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return String(Date.now());
  }
}

await build({
  entryPoints: ["src/sw/sw.ts"],
  outfile: "public/sw.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["safari16", "chrome110", "firefox115"],
  minify: true,
  legalComments: "none",
  define: { __SW_VERSION__: JSON.stringify(`${version()}-${Date.now()}`) },
  logLevel: "warning",
});
console.log("Service worker generado en public/sw.js");
