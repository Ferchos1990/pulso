import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "legacy/**",
    "playwright-report/**",
    "test-results/**",
    // Worker de MapLibre copiado en cada build
    "public/maplibre/**",
    // Service worker compilado desde src/sw/sw.ts
    "public/sw.js",
  ]),
]);

export default eslintConfig;
