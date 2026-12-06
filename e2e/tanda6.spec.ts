import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Tanda 6: metas anuales (con celebración) y objetivo ajustado en Comida. Cada test con su usuario de prueba.
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Tanda 6 E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

function madridDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
}

test("Metas: crea una meta semanal, se celebra al cumplirla, se cambia y se borra", async ({ page }) => {
  const year = madridDay().slice(0, 4);
  await page.goto("/hoy");
  const card = page.getByRole("region", { name: `Metas ${year}` });
  await expect(card).toBeVisible();
  await card.getByRole("link", { name: "Crear metas" }).click();
  await expect(page).toHaveURL(/\/metas$/);

  await page.getByRole("button", { name: "Nueva meta" }).click();
  const form = page.getByRole("dialog", { name: "Nueva meta" });
  await form.getByRole("button", { name: /^Constancia/ }).click();
  await form.getByRole("button", { name: "Todo", exact: true }).click();
  await form.getByRole("button", { name: "Por semana", exact: true }).click();
  await form.getByLabel("Número de veces").fill("1");
  await form.getByRole("button", { name: "Crear meta" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText("Meta creada.")).toBeVisible();
  const goal = page.getByRole("article", { name: "Entrenar (todo): 1 sesión por semana" });
  await expect(goal).toBeVisible();
  await expect(goal.getByText("Esta semana: 0 de 1 sesiones", { exact: true })).toBeVisible();

  // Una actividad hoy cumple la semana: celebración dentro de la app (una sola vez).
  await page.goto("/actividad");
  await page.getByRole("button", { name: "Caminar" }).click();
  await page.getByRole("button", { name: "Sin GPS" }).click();
  const sheet = page.getByRole("dialog", { name: "Registrar actividad" });
  await sheet.getByLabel("Fecha").fill(madridDay());
  await sheet.getByLabel("Hora").fill("00:05");
  await sheet.getByLabel("Duración (min)").fill("30");
  await sheet.getByLabel("Distancia (km)").fill("3");
  await sheet.getByRole("button", { name: "Guardar actividad" }).click();
  await expect(page).toHaveURL(/\/actividad\/[0-9a-f-]{36}$/);
  const party = page.getByRole("dialog", { name: "¡Periodo cumplido!" });
  await expect(party).toBeVisible();
  await expect(party.getByText("Semana cumplida: Entrenar (todo): 1 sesión por semana.")).toBeVisible();
  await party.getByRole("button", { name: "¡Genial!" }).click();
  await expect(party).toBeHidden();

  await page.goto("/metas");
  await expect(goal.getByText("Esta semana: 1 de 1 sesiones", { exact: true })).toBeVisible();
  await expect(goal.getByText("Cumplida 1 de 1 semana (100 %).", { exact: false })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "¡Periodo cumplido!" })).toBeHidden();

  // Cambiar el objetivo y borrar
  await goal.getByRole("button", { name: "Cambiar o borrar" }).click();
  const edit = page.getByRole("dialog", { name: "Cambiar meta" });
  await edit.getByLabel("Nuevo objetivo (sesiones)").fill("3");
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Meta actualizada.")).toBeVisible();
  const goal3 = page.getByRole("article", { name: "Entrenar (todo): 3 sesiones por semana" });
  await expect(goal3.getByText("Esta semana: 1 de 3 sesiones", { exact: true })).toBeVisible();
  await goal3.getByRole("button", { name: "Cambiar o borrar" }).click();
  await edit.getByRole("button", { name: "Borrar meta" }).click();
  await edit.getByRole("button", { name: "Borrar meta" }).click();
  await expect(page.getByText("Meta borrada.")).toBeVisible();
  await expect(goal3).toBeHidden();

  // Revisión anual y avisos (ahora en la pestaña Metas, no en Ajustes)
  await page.getByRole("link", { name: "Revisión anual" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Revisión ${year}` })).toBeVisible();
  await page.goto("/ajustes");
  await expect(page.getByRole("heading", { name: "Objetivos nutricionales" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir metas" })).toHaveCount(0);
  await page.goto("/metas");
  await expect(page.getByRole("switch", { name: "Avisarme al cumplir una meta" })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText(/En iPhone solo funcionan con Pulso añadida a la pantalla de inicio/)).toBeVisible();
});

test("Metas: «bajar 2 kg» con la media de 7 días y meta libre con pasos", async ({ page }) => {
  await page.goto("/cuerpo");
  await page.getByRole("button", { name: "Registrar peso", exact: true }).click();
  const weight = page.getByRole("dialog", { name: "Registrar peso" });
  await weight.getByLabel("Peso (kg)").fill("80");
  await weight.getByRole("button", { name: "Guardar" }).click();
  await expect(weight).toBeHidden();

  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Metas" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Metas" })).toBeVisible();
  await page.getByRole("button", { name: "Nueva meta" }).click();
  const form = page.getByRole("dialog", { name: "Nueva meta" });
  await form.getByRole("button", { name: /^Cuerpo/ }).click();
  await expect(form.getByText("Peso actual (media de 7 días): 80 kg")).toBeVisible();
  await form.getByLabel("¿Qué quieres conseguir?").fill("bajar 2 kg");
  await expect(form.getByText("Objetivo: 78 kg")).toBeVisible();
  await form.getByRole("button", { name: "Crear meta" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("article", { name: "Peso: bajar 2 kg, hasta 78 kg (media de 7 días)" })).toBeVisible();

  // Meta libre con 2 pasos: al completar el último se marca como cumplida.
  await page.getByRole("button", { name: "Nueva meta" }).click();
  await form.getByRole("button", { name: /^Meta libre/ }).click();
  await form.getByLabel("Tu meta").fill("Correr una media maratón");
  await form.getByLabel("Seguir el progreso por pasos").check();
  await form.getByLabel("Número de pasos").fill("2");
  await form.getByRole("button", { name: "Crear meta" }).click();
  await expect(form).toBeHidden();
  const free = page.getByRole("article", { name: "Correr una media maratón" });
  await expect(free.getByText("0 de 2 pasos")).toBeVisible();
  await free.getByRole("button", { name: "+ 1 paso" }).click();
  await expect(free.getByText("1 de 2 pasos")).toBeVisible();
  await free.getByRole("button", { name: "+ 1 paso" }).click();
  await expect(free.getByText("✓ Cumplida")).toBeVisible();
  const party = page.getByRole("dialog", { name: "¡Meta cumplida!" });
  await page.goto("/metas");
  await expect(party).toBeVisible();
  await party.getByRole("button", { name: "¡Genial!" }).click();
  await free.getByRole("button", { name: "Desmarcar" }).click();
  await expect(free.getByText("1 de 2 pasos")).toBeVisible();
});

test("Comida y Hoy: objetivo ajustado junto al fijo y franja del rango", async ({ page }) => {
  await page.goto("/comida");
  const box = page.getByLabel("Objetivo ajustado de hoy");
  await expect(box).toBeVisible();
  await expect(box.getByText(/Igual que tu objetivo fijo/)).toBeVisible();
  await expect(page.getByText("Franja sombreada: cumple entre 1600 y 2200 kcal")).toBeVisible();
  const breakfast = page.getByRole("region", { name: "Desayuno" });
  await expect(breakfast.getByText("Franja sombreada: cumple entre 280 y 460 kcal")).toBeVisible();
  await expect(breakfast.getByRole("meter", { name: "Calorías de desayuno" })).toHaveAttribute(
    "aria-valuetext",
    "0 de 400 kcal; cumple entre 280 y 460",
  );

  await breakfast.getByRole("button", { name: "Ver plan" }).click();
  const plan = page.getByRole("dialog", { name: /Desayuno/ });
  await expect(plan.getByText("Objetivo ajustado de hoy")).toBeVisible();
  await expect(plan.getByText(/se usa el más estricto de los dos/)).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/hoy");
  await expect(page.getByText(/Objetivo de hoy: 2\.?000 kcal/)).toBeVisible();
  await expect(page.getByText("(igual que el fijo)")).toBeVisible();
});
