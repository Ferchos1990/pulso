import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

// Carga .env.local para que los tests puedan crear usuarios de prueba en pulso-dev.
loadEnvConfig(process.cwd());

// Marca de esta ejecución: cada usuario de prueba la lleva y global-teardown borra todos los suyos.
process.env.PULSO_E2E_RUN ??= randomUUID();

const PORT = 3100;
const SIGNED_IN = "e2e/.auth/user.json";

export default defineConfig({
  testDir: "./e2e",
  // Limpieza de usuarios de prueba (ver e2e/helpers/users.ts).
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    // Crea un usuario de prueba, entra con él y guarda la sesión para los demás tests.
    { name: "setup", testMatch: /.*\.setup\.ts/, teardown: "cleanup" },
    // Borra ese usuario de prueba al terminar.
    { name: "cleanup", testMatch: /.*\.teardown\.ts/ },
    {
      name: "iphone",
      use: {
        ...devices["iPhone 14"],
        defaultBrowserType: "chromium",
        viewport: { width: 390, height: 844 },
        storageState: SIGNED_IN,
      },
      dependencies: ["setup"],
    },
    {
      name: "escritorio",
      use: { ...devices["Desktop Chrome"], storageState: SIGNED_IN },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
