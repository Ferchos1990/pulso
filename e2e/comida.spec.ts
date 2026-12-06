import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Cada test con su propio usuario de prueba en pulso-dev (datos ficticios).
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Comida E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

test("anota un día: buscador, añadido rápido, alimento propio, marcas, editar y quitar", async ({ page }) => {
  await page.goto("/comida");
  await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();
  const breakfast = page.getByRole("region", { name: "Desayuno" });
  // Objetivo por defecto 2000 kcal / 120 g → desayuno 400 kcal
  await expect(breakfast.getByText("Objetivo: 400 kcal · P 24 · H 40 · G 14 g")).toBeVisible();

  // Buscar un alimento base y añadir 150 g con cálculo en vivo
  await breakfast.getByRole("button", { name: "Añadir a desayuno" }).click();
  const sheet = page.getByRole("dialog", { name: "Añadir a desayuno" });
  await sheet.getByLabel("Buscar alimento").fill("pechuga de pollo");
  await sheet.getByRole("button", { name: /^Pechuga de pollo/ }).click();
  await sheet.getByLabel("Cantidad (g o ml)").fill("150");
  await expect(sheet.getByText("248")).toBeVisible();
  await sheet.getByRole("button", { name: "Añadir a desayuno" }).click();
  await expect(sheet).toBeHidden();
  await expect(breakfast.getByText("Pechuga de pollo")).toBeVisible();
  await expect(breakfast.getByText("✗ No cumple")).toBeVisible();
  await expect(breakfast.getByText(/Te quedaste corto: 248 de 400 kcal/)).toBeVisible();

  // Añadido rápido en la comida
  const lunch = page.getByRole("region", { name: "Comida", exact: true });
  await lunch.getByRole("button", { name: "Añadir a comida" }).click();
  const lunchSheet = page.getByRole("dialog", { name: "Añadir a comida" });
  await lunchSheet.getByRole("tab", { name: "Añadir rápido" }).click();
  await lunchSheet.getByLabel("Nombre").fill("Menú del día");
  await lunchSheet.getByLabel("Calorías (kcal)").fill("800");
  await lunchSheet.getByLabel("Proteína (g)").fill("50");
  await lunchSheet.getByRole("button", { name: "Añadir a comida" }).click();
  await expect(lunchSheet).toBeHidden();
  await expect(lunch.getByText("✓ Cumple")).toBeVisible();

  // Alimento propio en la cena (valores para una ración de 250 g)
  const dinner = page.getByRole("region", { name: "Cena" });
  await dinner.getByRole("button", { name: "Añadir a cena" }).click();
  const dinnerSheet = page.getByRole("dialog", { name: "Añadir a cena" });
  await dinnerSheet.getByRole("tab", { name: "Nuevo alimento" }).click();
  await dinnerSheet.getByLabel("Nombre").fill("Guiso E2E");
  await dinnerSheet.getByLabel("Valores para (g o ml)").fill("250");
  await dinnerSheet.getByLabel("Calorías (kcal)").fill("800");
  await dinnerSheet.getByLabel("Proteína (g)").fill("60");
  await dinnerSheet.getByRole("button", { name: "Guardar alimento" }).click();
  // Pasa directo a la cantidad con la ración como valor inicial
  await expect(dinnerSheet.getByLabel("Cantidad (g o ml)")).toHaveValue("250");
  await dinnerSheet.getByRole("button", { name: "Añadir a cena" }).click();
  await expect(dinnerSheet).toBeHidden();
  await expect(dinner.getByText("Guiso E2E")).toBeVisible();

  // Día completo: 248 + 800 + 800 = 1848 kcal (≥ 80 %), proteína 46,5 + 50 + 60 ≥ 85 % de 120 → dentro.
  await expect(page.getByText("✓ Día dentro del objetivo")).toBeVisible();
  // El desayuno corto queda compensado
  await expect(breakfast.getByText("✓ Compensada")).toBeVisible();

  // Barras de kcal y macros en cada toma, como en el total del día (tanda 5)
  await expect(breakfast.getByRole("meter", { name: "Calorías de desayuno" })).toBeVisible();
  await expect(breakfast.getByRole("meter", { name: "Proteína de desayuno" })).toBeVisible();
  await expect(breakfast.getByRole("meter", { name: "Hidratos de desayuno" })).toBeVisible();
  await expect(breakfast.getByRole("meter", { name: "Grasa de desayuno" })).toBeVisible();

  // Marca manual y quitarla. Ya no existe la marca «Libre» (tanda 5).
  await expect(breakfast.getByRole("button", { name: "Libre" })).toHaveCount(0);
  await breakfast.getByRole("button", { name: "✗ No" }).click();
  await expect(breakfast.getByText("✗ No cumple")).toBeVisible();
  await breakfast.getByRole("button", { name: "✗ No" }).click();
  await expect(breakfast.getByText("✓ Compensada")).toBeVisible();

  // Ver plan
  await breakfast.getByRole("button", { name: "Ver plan" }).click();
  const planSheet = page.getByRole("dialog", { name: /Desayuno/ });
  await expect(planSheet.getByText("Cuenta como cumplida entre 280 y 460 kcal")).toBeVisible();
  await page.keyboard.press("Escape");

  // Editar la cantidad de un registro
  await breakfast.getByRole("button", { name: /Pechuga de pollo/ }).click();
  const editor = page.getByRole("dialog", { name: "Editar registro" });
  await editor.getByLabel("Cantidad (g o ml)").fill("200");
  await expect(editor.getByLabel("Calorías (kcal)")).toHaveValue("330");
  await editor.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(editor).toBeHidden();
  await expect(breakfast.getByText("200 g · P 62")).toBeVisible();

  // Quitar el registro rápido
  await lunch.getByRole("button", { name: /Menú del día/ }).click();
  await page.getByRole("dialog", { name: "Editar registro" }).getByRole("button", { name: "Quitar del registro" }).click();
  await expect(lunch.getByText("Menú del día")).toBeHidden();
  await expect(page.getByText("✓ Día dentro del objetivo")).toBeHidden();

  // Resumen: mes y año
  await page.getByRole("link", { name: "Mes", exact: true }).click();
  await expect(page.getByText("comidas cumplidas")).toBeVisible();
  await page.getByRole("link", { name: "Año", exact: true }).click();
  await expect(page.getByText(String(new Date().getFullYear()), { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Periodo anterior" }).click();
  await expect(page.getByText(String(new Date().getFullYear() - 1), { exact: true })).toBeVisible();
});

test("objetivos nutricionales y plan por comidas en Ajustes", async ({ page }) => {
  await page.goto("/ajustes");
  const goals = page.getByRole("region", { name: "Objetivos nutricionales" });
  await goals.getByLabel("Calorías al día (kcal)").fill("2500");
  await goals.getByLabel("Proteína (g)").fill("150");
  await expect(goals.getByRole("button", { name: "Mantenimiento" })).toHaveAttribute("aria-pressed", "true");
  await goals.getByRole("button", { name: "Déficit" }).click();
  await goals.getByRole("button", { name: "Guardar objetivos" }).click();
  await expect(goals.getByText("Objetivos guardados.")).toBeVisible();
  await page.reload();
  await expect(goals.getByLabel("Calorías al día (kcal)")).toHaveValue("2500");
  await expect(goals.getByRole("button", { name: "Déficit" })).toHaveAttribute("aria-pressed", "true");

  const plan = page.getByRole("region", { name: "Plan por comidas" });
  await plan.getByRole("button", { name: "Repartir mi objetivo 20/40/40" }).click();
  const breakfast = plan.getByRole("group", { name: "Desayuno" });
  await expect(breakfast.getByLabel("kcal")).toHaveValue("500");
  await expect(breakfast.getByLabel("Mín. proteína")).toHaveValue("21");
  await breakfast.getByLabel("kcal").fill("450");
  await breakfast.getByLabel("Otras indicaciones (texto libre, una por línea)").fill("Tostada con huevo\nYogur con avena");
  await plan.getByRole("button", { name: "Guardar plan" }).click();
  await expect(plan.getByText("Plan guardado.")).toBeVisible();

  await page.goto("/comida");
  const b = page.getByRole("region", { name: "Desayuno" });
  await expect(b.getByText("Objetivo: 450 kcal · P 30 · H")).toBeVisible();
  await b.getByRole("button", { name: "Ver plan" }).click();
  await expect(page.getByRole("dialog").getByText("Yogur con avena")).toBeVisible();
  // Déficit: la toma cumple entre el 60 % y el 105 % (270–473 kcal de 450)
  await expect(page.getByRole("dialog").getByText("Tipo de objetivo: Déficit")).toBeVisible();
  await expect(page.getByRole("dialog").getByText(/entre 270 y 473 kcal/)).toBeVisible();
  await page.keyboard.press("Escape");

  // Quitar el plan vuelve al reparto automático
  await page.goto("/ajustes#plan");
  await plan.getByRole("button", { name: "Quitar plan y usar el reparto automático" }).click();
  await page.getByRole("dialog", { name: "¿Quitar el plan por comidas?" }).getByRole("button", { name: "Quitar plan" }).click();
  await expect(plan.getByText("Plan quitado. Se usa el reparto automático.")).toBeVisible();
  await page.goto("/comida");
  await expect(page.getByRole("region", { name: "Desayuno" }).getByText("Objetivo: 500 kcal")).toBeVisible();
});

test("filtra el buscador por categoría y encuentra los alimentos nuevos", async ({ page }) => {
  await page.goto("/comida");
  const lunch = page.getByRole("region", { name: "Comida", exact: true });
  await lunch.getByRole("button", { name: "Añadir a comida" }).click();
  const sheet = page.getByRole("dialog", { name: "Añadir a comida" });
  const filters = sheet.getByRole("group", { name: "Filtrar por categoría" });

  await filters.getByRole("button", { name: "Vegetales" }).click();
  await expect(filters.getByRole("button", { name: "Vegetales" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: /^Cebolla \(cruda\)/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Pechuga de pollo/ })).toHaveCount(0);

  // Texto + categoría: "garbanzos" en Carbohidratos y legumbres → crudos y cocidos
  await filters.getByRole("button", { name: "Carbohidratos y legumbres" }).click();
  await sheet.getByLabel("Buscar alimento").fill("garbanzos");
  await expect(sheet.getByRole("button", { name: /^Garbanzos \(crudos\)/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Garbanzos cocidos/ })).toBeVisible();

  // Añadir uno nuevo con sus valores USDA por 100 g
  await sheet.getByRole("button", { name: /^Garbanzos \(crudos\)/ }).click();
  await sheet.getByLabel("Cantidad (g o ml)").fill("100");
  await sheet.getByRole("button", { name: "Añadir a comida" }).click();
  await expect(sheet).toBeHidden();
  await expect(lunch.getByText("Garbanzos (crudos)")).toBeVisible();
  await expect(lunch.getByText("378 kcal")).toBeVisible();
});

test("comida rápida: opción del plan con un toque y repetir lo de ayer", async ({ page }) => {
  // Plan con una opción de desayuno (avena + pechuga de pollo)
  await page.goto("/ajustes");
  const plan = page.getByRole("region", { name: "Plan por comidas" });
  const breakfast = plan.getByRole("group", { name: "Desayuno" });
  await breakfast.getByRole("button", { name: "+ Añadir opción a desayuno" }).click();
  await breakfast.getByLabel("Buscar alimento").fill("pechuga de pollo");
  await breakfast.getByRole("button", { name: /^Pechuga de pollo/ }).first().click();
  await breakfast.getByLabel("Gramos de Pechuga de pollo").fill("150");
  await breakfast.getByLabel("Nombre (opcional)").fill("Salada");
  await plan.getByRole("button", { name: "Guardar plan" }).click();
  await expect(plan.getByText("Plan guardado.")).toBeVisible();

  // Ayer: anotar la opción con un toque
  const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(Date.now() - 86400000));
  await page.goto(`/comida?dia=${yesterday}`);
  const b = page.getByRole("region", { name: "Desayuno" });
  await b.getByRole("button", { name: /Anotar Salada/ }).click();
  await expect(b.getByText("Pechuga de pollo")).toBeVisible();
  await expect(b.getByText("248", { exact: true })).toBeVisible();
  // Espera a que se guarde (el cambio se ve al instante y se guarda detrás).
  await expect(b.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText(/No hemos podido|ya no está en tu plan|Sin conexión/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("region", { name: "Desayuno" }).getByText("Pechuga de pollo")).toBeVisible();

  // Hoy: repetir lo de ayer
  await page.goto("/comida");
  const today = page.getByRole("region", { name: "Desayuno" });
  await expect(today.getByText("Pechuga de pollo")).toHaveCount(0);
  await today.getByRole("button", { name: /Repetir lo de ayer/ }).click();
  await expect(today.getByText("Pechuga de pollo")).toBeVisible();
  await expect(today.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  await page.reload();
  await expect(page.getByRole("region", { name: "Desayuno" }).getByText("Pechuga de pollo")).toBeVisible();
});
