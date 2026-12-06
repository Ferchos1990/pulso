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
  // Lista compacta (tanda 7): nombre corto, valor sobre objetivo y barra.
  const goal = page.getByRole("button", { name: /^Entrenar 1 vez por semana/ });
  await expect(goal).toBeVisible();
  await expect(goal).toContainText("0 / 1");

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
  await expect(page.getByRole("dialog", { name: "¡Periodo cumplido!" })).toBeHidden();
  await expect(goal).toContainText("1 / 1");

  // Detalle: historial de semanas y acciones
  await goal.click();
  const detail = page.getByRole("dialog", { name: "Entrenar 1 vez por semana" });
  await expect(detail.getByText(/1 de 1 semanas cumplidas/)).toBeVisible();
  await expect(detail.getByRole("region", { name: "Evolución" })).toBeVisible();

  // Cambiar el objetivo y borrar
  await detail.getByRole("button", { name: "Cambiar", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Cambiar meta" });
  await edit.getByLabel("Nuevo objetivo (sesiones)").fill("3");
  await edit.getByRole("button", { name: "Guardar" }).click();
  const detail3 = page.getByRole("dialog", { name: "Entrenar 3 veces por semana" });
  await expect(detail3.getByText("Meta actualizada.")).toBeVisible();
  await expect(detail3.getByText("Esta semana te faltan 2 sesiones.")).toBeVisible();
  await detail3.getByRole("button", { name: "Borrar", exact: true }).click();
  await detail3.getByRole("button", { name: "Borrar meta" }).click();
  await expect(page.getByText("Meta borrada.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Aún no tienes metas en/ })).toBeVisible();

  // Sin metas: ejemplos de un toque
  await page.getByRole("button", { name: /Correr 100 km este año/ }).click();
  await expect(page.getByText("Meta creada: Correr 100 km este año.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Correr 100 km/ })).toContainText("0 / 100 km");

  // Revisión anual y avisos (discretos, al final de Metas)
  await page.getByRole("link", { name: /Revisión anual/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Revisión ${year}` })).toBeVisible();
  await page.goto("/ajustes");
  await expect(page.getByRole("heading", { name: "Objetivos nutricionales" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir metas" })).toHaveCount(0);
  await page.goto("/metas");
  await page.getByText("Avisos al cumplir una meta").click();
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
  await expect(page.getByRole("button", { name: /^Bajar 2 kg/ })).toContainText("0 / 2 kg");

  // Meta libre con 2 pasos: al completar el último se marca como cumplida.
  await page.getByRole("button", { name: "Nueva meta" }).click();
  await form.getByRole("button", { name: /^Meta libre/ }).click();
  await form.getByLabel("Tu meta").fill("Correr una media maratón");
  await form.getByLabel("Seguir el progreso por pasos").check();
  await form.getByLabel("Número de pasos").fill("2");
  await form.getByRole("button", { name: "Crear meta" }).click();
  await expect(form).toBeHidden();
  const free = page.getByRole("button", { name: /^Correr una media maratón/ });
  await expect(free).toContainText("0 / 2 pasos");
  await free.click();
  const detail = page.getByRole("dialog", { name: "Correr una media maratón" });
  await detail.getByRole("button", { name: "+ 1 paso" }).click();
  await expect(detail.getByText("Paso apuntado.")).toBeVisible();
  await expect(detail.getByText("Te falta 1 paso.")).toBeVisible();
  await detail.getByRole("button", { name: "+ 1 paso" }).click();
  await expect(detail.getByText("✓ Cumplida")).toBeVisible();
  const party = page.getByRole("dialog", { name: "¡Meta cumplida!" });
  await page.goto("/metas");
  await expect(party).toBeVisible();
  await party.getByRole("button", { name: "¡Genial!" }).click();
  // Las cumplidas van plegadas debajo de «En curso».
  await page.getByText(/Cumplidas · 1/).click();
  await free.click();
  await detail.getByRole("button", { name: "Desmarcar como cumplida" }).click();
  await expect(detail.getByText("Meta marcada como no cumplida.")).toBeVisible();
  await expect(detail.getByText("1 / 2 pasos")).toBeVisible();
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
