import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Cada test con su propio usuario de prueba en pulso-dev (datos ficticios).
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Hoy E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user.id);
});

test("Hoy muestra kcal, accesos, semana y calendario; el día abre «entreno pasado» en Entrenar", async ({ page }) => {
  await page.goto("/hoy");
  await expect(page.getByText("Hola, Hoy E2E", { exact: false })).toBeVisible();
  await expect(page.getByText("kcal por comer")).toBeVisible();
  await expect(page.getByRole("link", { name: /Registrar peso/ })).toHaveAttribute("href", "/cuerpo?registrar=peso");
  await expect(page.getByText("0 días activos", { exact: false })).toBeVisible();

  const cal = page.getByRole("region", { name: "Calendario" });
  const todayLabel = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" }).format(new Date());
  await cal.getByRole("button", { name: todayLabel, exact: true }).click();
  const day = page.getByRole("dialog");
  await expect(day.getByText("Día de descanso.")).toBeVisible();
  await day.getByRole("link", { name: "Añadir entreno de gimnasio este día" }).click();
  await expect(page.getByRole("dialog", { name: "Registrar entreno pasado" })).toBeVisible();

  // Mes anterior
  await page.goto("/hoy");
  await page.getByRole("link", { name: "Mes anterior" }).click();
  await expect(page).toHaveURL(/\/hoy\?mes=\d{4}-\d{2}$/);
  await expect(page.getByRole("link", { name: "Mes siguiente" })).toBeVisible();
});

test("Informes: consolidado semanal y mensual, con enlaces a los informes de cada sección", async ({ page }) => {
  await page.goto("/informes");
  for (const h of ["Qué dicen tus datos", "Balance energético", "Peso, balance y cumplimiento", "Entrenamiento y proteína"]) {
    await expect(page.getByRole("heading", { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByText(/Cuando lleves unas semanas registrando/)).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar en Excel" }).click();
  expect((await download).suggestedFilename()).toMatch(/^pulso-consolidado-semanal-.*\.xlsx$/);
  await page.getByRole("link", { name: "Mensual" }).click();
  await expect(page).toHaveURL(/vista=mensual/);
  await expect(page.getByText(/Cuando lleves unos meses registrando/)).toBeVisible();

  // Informes de cada sección
  await page.getByRole("navigation", { name: "Informes de cada sección" }).getByRole("link", { name: "Entrenar" }).click();
  await expect(page).toHaveURL(/\/entrenar\/informes$/);
  await expect(page.getByRole("heading", { name: "Frecuencia por grupo muscular" })).toBeVisible();
  await expect(page.getByText("Registra entrenos para ver tu progreso")).toBeVisible();
  await page.goto("/comida/informes?vista=mensual");
  await expect(page.getByRole("heading", { name: "Este mes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Calorías y macros" })).toBeVisible();
  await page.goto("/actividad/informes");
  await expect(page.getByRole("heading", { name: "Por deporte" })).toBeVisible();
  await page.getByRole("navigation", { name: "Apartados de la sección" }).getByRole("link", { name: "Actividad" }).click();
  await expect(page).toHaveURL(/\/actividad$/);
});

test("Ajustes: descanso por defecto y campana", async ({ page }) => {
  await page.goto("/ajustes#entrenamiento");
  const s = page.getByRole("region", { name: "Entrenamiento" });
  await s.getByLabel("Descanso por defecto entre series").selectOption("120");
  await s.getByLabel("Campana al terminar el descanso").uncheck();
  await s.getByRole("button", { name: "Guardar" }).click();
  await expect(s.getByText("Ajustes guardados.")).toBeVisible();
  await page.reload();
  await expect(s.getByLabel("Descanso por defecto entre series")).toHaveValue("120");
  await expect(s.getByLabel("Campana al terminar el descanso")).not.toBeChecked();
});
