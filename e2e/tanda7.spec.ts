import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Tanda 7: meal prep semanal. Cada test con su usuario de prueba (se borra al terminar).
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Tanda 7 E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

test("Meal prep: crea un lote, lo planifica hoy y lo cumple con un toque", async ({ page }) => {
  await page.goto("/comida");
  await page.getByRole("link", { name: "Meal prep", exact: true }).click();
  await expect(page).toHaveURL(/\/comida\/meal-prep$/);
  await expect(page.getByRole("heading", { level: 1, name: "Meal prep" })).toBeVisible();

  // Lote: 600 g de pechuga + arroz, 4 raciones
  await page.getByRole("button", { name: "+ Nuevo lote" }).click();
  const sheet = page.getByRole("dialog", { name: "Nuevo lote" });
  await sheet.getByLabel("Nombre del lote").fill("Pollo con arroz E2E");
  await sheet.getByRole("searchbox").fill("pechuga de pollo");
  await sheet.getByRole("button", { name: /^Pechuga de pollo/ }).first().click();
  await sheet.getByLabel("Gramos de Pechuga de pollo").fill("600");
  await sheet.getByRole("button", { name: "+ Añadir ingrediente" }).click();
  await sheet.getByRole("searchbox").fill("arroz blanco cocido");
  await sheet.getByRole("button", { name: /^Arroz blanco cocido/ }).first().click();
  await sheet.getByLabel("Gramos de Arroz blanco cocido").fill("800");
  await sheet.getByLabel(/Número de raciones/).fill("4");
  await expect(sheet.getByText("Por ración")).toBeVisible();
  await sheet.getByRole("button", { name: "Crear lote" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Lote creado.")).toBeVisible();
  await expect(page.getByText("Pollo con arroz E2E: 4 de 4")).toBeVisible();

  // Planificar la comida de hoy con 1 ración
  await page.getByRole("button", { name: /^Comida de hoy: planificar/ }).click();
  const slot = page.getByRole("dialog", { name: /^Comida · / });
  await slot.getByRole("radio", { name: /Pollo con arroz E2E/ }).click();
  await slot.getByRole("button", { name: "Guardar" }).click();
  await expect(slot).toBeHidden();
  await expect(page.getByText("Pollo con arroz E2E: 3 de 4")).toBeVisible();

  // Duplicar el lote
  await page.getByRole("button", { name: /Pollo con arroz E2E.*quedan 3/ }).click();
  const edit = page.getByRole("dialog", { name: "Editar lote" });
  await edit.getByRole("button", { name: "Duplicar" }).click();
  await expect(page.getByText("Lote duplicado.")).toBeVisible();
  await expect(page.getByText("Pollo con arroz E2E (copia): 4 de 4")).toBeVisible();

  // En Comida: «Cumplí el meal prep» anota los alimentos de la ración
  await page.goto("/comida");
  const lunch = page.getByRole("region", { name: "Comida", exact: true });
  await expect(lunch.getByText("Pollo con arroz E2E")).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await lunch.getByRole("button", { name: "Cumplí el meal prep" }).click();
  await saved;
  await expect(lunch.getByText("✓ Meal prep seguido")).toBeVisible();
  await expect(lunch.getByRole("button", { name: /^Pechuga de pollo/ })).toBeVisible();
  await expect(lunch.getByRole("button", { name: /^Arroz blanco cocido/ })).toBeVisible();

  // Resumen de la semana y Hoy
  await page.reload();
  await expect(page.getByText(/Meal prep seguido:\s*1 de 1 comida planificada/)).toBeVisible();
  await page.goto("/hoy");
  await expect(page.getByText(/1 de 1 comida planificada/)).toBeVisible();
});

test("Meal prep: «Comí otra cosa» abre el añadido manual y lo marca como no seguido", async ({ page }) => {
  await page.goto("/comida/meal-prep");
  // Comida suelta en la cena de hoy
  await page.getByRole("button", { name: /^Cena de hoy: planificar/ }).click();
  const slot = page.getByRole("dialog", { name: /^Cena · / });
  await expect(slot.getByRole("button", { name: "Comida suelta" })).toHaveAttribute("aria-pressed", "true");
  await slot.getByLabel("Nombre (opcional)").fill("Ensalada E2E");
  await slot.getByRole("searchbox").fill("pechuga de pollo");
  await slot.getByRole("button", { name: /^Pechuga de pollo/ }).first().click();
  await slot.getByRole("button", { name: "Guardar" }).click();
  await expect(slot).toBeHidden();

  await page.goto("/comida");
  const dinner = page.getByRole("region", { name: "Cena", exact: true });
  // Espera a que el servidor confirme antes de cerrar la hoja (Escape corta las peticiones en WebKit).
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await dinner.getByRole("button", { name: "Comí otra cosa" }).click();
  await saved;
  await expect(page.getByRole("dialog", { name: "Añadir a cena" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dinner.getByText("Comiste otra cosa")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Cena", exact: true }).getByText("Comiste otra cosa")).toBeVisible();

  // Vaciar semana conserva lo respondido
  await page.goto("/comida/meal-prep");
  await page.getByRole("button", { name: "Vaciar semana" }).click();
  await page.getByRole("dialog", { name: "¿Vaciar la semana?" }).getByRole("button", { name: "Vaciar semana" }).click();
  await expect(page.getByText(/Se conserva 1 toma ya respondida/)).toBeVisible();
});
