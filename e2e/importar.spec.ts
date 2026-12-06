import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { countRows, createTestUser, deleteTestUser, hasImportFunction, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Copia de ejemplo con datos inventados (la misma que usan los tests de Vitest).
const FIXTURE = join(__dirname, "..", "src", "lib", "logic", "__fixtures__", "pulso-v1-ejemplo.json");

test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Importación E2E");
  await logIn(page, user);
  await page.goto("/ajustes#importar");
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

test("muestra el resumen del archivo sin importar nada", async ({ page }) => {
  await page.getByLabel("Archivo de copia (JSON)").setInputFiles(FIXTURE);
  const resumen = page.locator("dl");
  await expect(resumen.getByText("Entrenos")).toBeVisible();
  await expect(resumen.locator("div", { hasText: "Comidas registradas" }).locator("dd")).toHaveText("4 (2 días)");
  await expect(resumen.locator("div", { hasText: "Plan por comidas" }).locator("dd")).toHaveText("Sí");
  await expect(page.getByText("El PIN del Pulso anterior no se importa")).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByLabel("Archivo de copia (JSON)")).toBeVisible();
  expect(await countRows("workouts", user.id)).toBe(0);
});

test("rechaza un archivo que no es una copia del v1", async ({ page }) => {
  await page.getByLabel("Archivo de copia (JSON)").setInputFiles({
    name: "otra-cosa.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"hola":"mundo"}'),
  });
  await expect(page.getByText("Este archivo no parece una copia de Pulso v1.")).toBeVisible();
});

test("importa y, si se repite, no duplica", async ({ page }) => {
  test.skip(!(await hasImportFunction()), "Aplica antes la migración 0005 en Supabase");
  for (const vez of [1, 2]) {
    await page.getByLabel("Archivo de copia (JSON)").setInputFiles(FIXTURE);
    await page.getByRole("button", { name: "Importar", exact: true }).click();
    await expect(page.getByText(/Importación terminada/)).toBeVisible({ timeout: 30_000 });
    // 20: la marca «libre» del v1 ya no se importa (tanda 5).
    if (vez === 1) await expect(page.getByText(/^Importación terminada: 20 registros nuevos/)).toBeVisible();
    else await expect(page.getByText("Importación terminada: 0 registros nuevos; 20 ya estaban y no se han duplicado.")).toBeVisible();
    await page.getByRole("button", { name: "Importar otro archivo" }).click();
  }
  expect(await countRows("workouts", user.id)).toBe(2);
  expect(await countRows("food_entries", user.id)).toBe(4);
  expect(await countRows("body_measurements", user.id)).toBe(2);
  expect(await countRows("activities", user.id)).toBe(3);
  expect(await countRows("routines", user.id)).toBe(2);
});
