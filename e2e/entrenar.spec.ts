import { expect, test, type Page } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Cada test con su propio usuario de prueba en pulso-dev (datos ficticios).
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Entrenar E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

async function pickExercise(page: Page, search: string, name: string) {
  const dialog = page.getByRole("dialog", { name: "Elegir ejercicio" });
  await dialog.getByLabel("Buscar ejercicio").fill(search);
  await dialog.getByRole("button", { name: new RegExp(`^${name}`) }).first().click();
  await expect(dialog).toBeHidden();
}

test("crea una rutina, entrena, guarda, edita y borra", async ({ page }) => {
  await page.goto("/entrenar");
  await page.getByRole("link", { name: "Nueva rutina" }).click();
  await page.getByLabel("Nombre").fill("Fullbody A");

  await page.getByRole("button", { name: "Añadir ejercicio" }).click();
  await pickExercise(page, "press banca", "Press banca");

  // Ejercicio propio creado desde el selector
  await page.getByRole("button", { name: "Añadir ejercicio" }).click();
  const picker = page.getByRole("dialog", { name: "Elegir ejercicio" });
  await picker.getByLabel("Buscar ejercicio").fill("Remo Gironda E2E");
  await expect(picker.getByText("No hay ejercicios con ese nombre")).toBeVisible();
  await picker.getByRole("combobox", { name: "Grupo" }).selectOption("back");
  await picker.getByRole("button", { name: "Crear y elegir" }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByText("2. Remo Gironda E2E")).toBeVisible();

  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/entrenar$/);
  await expect(page.getByText("Press banca, Remo Gironda E2E")).toBeVisible();

  // Sesión en directo
  await page.getByRole("button", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/entrenar\/sesion$/);
  const bench = page.getByRole("region", { name: "Press banca" });
  await bench.getByLabel("Kilos serie 1").fill("80");
  await bench.getByLabel("Repeticiones serie 1").fill("10");
  await bench.getByLabel("RPE serie 1").fill("8,5");
  await bench.getByRole("button", { name: "Marcar serie 1 hecha" }).click();
  // Arranca el descanso (90 s por defecto)
  await expect(page.getByRole("timer")).toContainText("Descanso");
  await page.getByRole("button", { name: "Saltar" }).click();
  await expect(page.getByRole("timer")).toBeHidden();

  // El borrador sobrevive a recargar la página
  await page.reload();
  await expect(page.getByRole("region", { name: "Press banca" }).getByLabel("Kilos serie 1")).toHaveValue("80");

  // Descartar pide confirmación dentro de la app; cancelamos
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByRole("dialog", { name: "¿Descartar este entreno?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();

  await page.getByRole("button", { name: "Terminar" }).click();
  await expect(page).toHaveURL(/\/entrenar\/historial\/.+guardado=1/);
  await expect(page.getByText("Entreno guardado.")).toBeVisible();
  await expect(page.getByText("80×10 @8,5")).toBeVisible();

  // Editar: cambia los kilos
  await page.getByRole("button", { name: "Editar entreno" }).click();
  await expect(page).toHaveURL(/\/entrenar\/sesion$/);
  await expect(page.getByText(/Editando · Fullbody A/)).toBeVisible();
  await page.getByRole("region", { name: "Press banca" }).getByLabel("Kilos serie 1").fill("82,5");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("82,5×10 @8,5")).toBeVisible();

  // La siguiente sesión muestra "Anterior" y la sugerencia de progresión
  await page.goto("/entrenar");
  await page.getByRole("button", { name: "Empezar" }).click();
  const next = page.getByRole("region", { name: "Press banca" });
  await expect(next.getByText("82,5×10")).toBeVisible();
  await expect(next.getByText("Repite 82,5 kg hasta consolidarla.")).toBeVisible();
  await page.getByRole("button", { name: "Descartar" }).click();
  await page.getByRole("button", { name: "Descartar", exact: true }).last().click();
  await expect(page).toHaveURL(/\/entrenar$/);

  // Borrar el entreno desde el historial
  await page.getByRole("link", { name: /Fullbody A/ }).click();
  await page.getByRole("button", { name: "Borrar entreno" }).click();
  await page.getByRole("dialog", { name: "¿Borrar este entreno?" }).getByRole("button", { name: "Borrar entreno" }).click();
  await expect(page).toHaveURL(/\/entrenar$/);
  await expect(page.getByText("Empieza una rutina y guarda tu primer entreno.")).toBeVisible();
});

test("superserie sin descanso avisa de pasar al siguiente", async ({ page }) => {
  await page.goto("/entrenar/rutina/nueva");
  await page.getByLabel("Nombre").fill("Superseries");
  await page.getByRole("button", { name: "Añadir ejercicio" }).click();
  await pickExercise(page, "curl martillo", "Curl martillo");
  await page.getByRole("button", { name: "Añadir ejercicio" }).click();
  await pickExercise(page, "press frances", "Press francés");
  const items = page.getByRole("listitem");
  await items.nth(0).getByLabel("Descanso").selectOption("0");
  await items.nth(0).getByLabel("Superserie").fill("1");
  await items.nth(1).getByLabel("Superserie").fill("1");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/entrenar$/);

  await page.getByRole("button", { name: "Empezar" }).click();
  await page.getByRole("region", { name: "Curl martillo" }).getByRole("button", { name: "Marcar serie 1 hecha" }).click();
  await expect(page.getByText("Superserie: sin descanso, pasa a Press francés")).toBeVisible();
  await expect(page.getByRole("timer")).toBeHidden();
});

test("registra un entreno pasado con fecha, hora y duración", async ({ page }) => {
  await page.goto("/entrenar");
  await page.getByRole("button", { name: "Registrar entreno pasado" }).click();
  const sheet = page.getByRole("dialog", { name: "Registrar entreno pasado" });
  await sheet.getByLabel("Fecha").fill("2026-11-20");
  await sheet.getByLabel("Hora").fill("19:30");
  await sheet.getByLabel("Minutos").fill("45");
  await sheet.getByRole("button", { name: /Entreno libre/ }).click();

  await expect(page).toHaveURL(/\/entrenar\/sesion$/);
  await expect(page.getByText(/Entreno pasado · Entreno libre/)).toBeVisible();
  await page.getByRole("button", { name: "Añadir ejercicio" }).click();
  await pickExercise(page, "dominadas", "Dominadas");
  const pull = page.getByRole("region", { name: "Dominadas" });
  await pull.getByLabel("Kilos serie 1").fill("0");
  await pull.getByLabel("Repeticiones serie 1").fill("8");
  await pull.getByRole("button", { name: "Marcar serie 1 hecha" }).click();
  // En un entreno pasado no hay temporizador de descanso
  await expect(page.getByRole("timer")).toBeHidden();
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page.getByText("viernes, 20 de noviembre · 19:30")).toBeVisible();
  await expect(page.getByText("45:00")).toBeVisible();
  await expect(page.getByText("0×8")).toBeVisible();
});
