import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Tanda 5: Alimentos, «Desde» en Cuerpo e importar recorridos. Cada test con su usuario de prueba.
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Tanda 5 E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

test("Alimentos: crea, edita, duplica un alimento base y borra", async ({ page }) => {
  await page.goto("/comida");
  await page.getByRole("link", { name: "Alimentos", exact: true }).click();
  await expect(page).toHaveURL(/\/comida\/alimentos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Alimentos" })).toBeVisible();

  // Crear uno propio
  await page.getByRole("button", { name: "Nuevo alimento" }).click();
  const create = page.getByRole("dialog", { name: "Nuevo alimento" });
  await create.getByLabel("Nombre").fill("Bizcocho E2E");
  await create.getByLabel("Calorías (kcal)").fill("400");
  await create.getByLabel("Proteína (g)").fill("6");
  await create.getByRole("button", { name: "Guardar alimento" }).click();
  await expect(create).toBeHidden();
  await expect(page.getByText("«Bizcocho E2E» añadido a tus alimentos.")).toBeVisible();

  // Editarlo
  await page.getByRole("searchbox", { name: "Buscar alimento" }).fill("bizcocho e2e");
  await page.getByRole("button", { name: /Bizcocho E2E/ }).click();
  const edit = page.getByRole("dialog", { name: "Editar alimento" });
  await edit.getByLabel("Calorías (kcal)").fill("380");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("button", { name: /Bizcocho E2E.*380/ })).toBeVisible();

  // Borrarlo: avisa de que no se ha usado
  await page.getByRole("button", { name: /Bizcocho E2E/ }).click();
  await edit.getByRole("button", { name: "Eliminar alimento" }).click();
  await expect(edit.getByText("No lo has usado en ninguna comida.")).toBeVisible();
  await edit.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(page.getByText("Alimento eliminado.")).toBeVisible();

  // Base: no se edita, se duplica
  await page.getByRole("searchbox", { name: "Buscar alimento" }).fill("");
  await page.getByRole("button", { name: "Base", exact: true }).click();
  const first = page.locator("ul li button").first();
  const baseName = (await first.locator("span.truncate").textContent())!.trim();
  await first.click();
  const base = page.getByRole("dialog", { name: baseName });
  await expect(base.getByText("Los alimentos base no se pueden editar.")).toBeVisible();
  await base.getByRole("button", { name: "Duplicar y editar" }).click();
  const copy = page.getByRole("dialog", { name: "Duplicar y editar" });
  await expect(copy.getByLabel("Nombre")).toHaveValue(`${baseName} (mío)`);
  await copy.getByRole("button", { name: "Guardar copia" }).click();
  await expect(page.getByText(`«${baseName} (mío)» añadido a tus alimentos.`)).toBeVisible();

  // También desde Ajustes
  await page.goto("/ajustes");
  await page.getByRole("link", { name: "Abrir alimentos" }).click();
  await expect(page).toHaveURL(/\/comida\/alimentos$/);
});

test("Cuerpo: «Desde» filtra la tabla y recuerda la elección", async ({ page }) => {
  await page.goto("/cuerpo");
  for (const kg of ["80", "79"]) {
    await page.getByRole("button", { name: "Registrar peso", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Registrar peso" });
    await sheet.getByLabel("Peso (kg)").fill(kg);
    await sheet.getByRole("button", { name: "Guardar" }).click();
    await expect(sheet).toBeHidden();
  }
  const quick = page.getByRole("group", { name: "Accesos rápidos de fecha" });
  await expect(quick.getByRole("button", { name: "Última medición del entrenador" })).toBeDisabled();
  await quick.getByRole("button", { name: "Último mes" }).click();
  await expect(quick.getByRole("button", { name: "Último mes" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Gráficos, tabla, variaciones y Excel desde el/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: "Accesos rápidos de fecha" }).getByRole("button", { name: "Último mes" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Todo", exact: true }).click();
  await expect(page.getByText("Se muestra todo el histórico.")).toBeVisible();
});

/** GPX de 21 puntos hacia el norte, 10 m cada 5 s, con altitud. */
function gpx(startIso: string): string {
  const t0 = Date.parse(startIso);
  const pts = Array.from({ length: 21 }, (_, i) => {
    const lat = 40.4168 + (i * 10) / 111_195;
    const time = new Date(t0 + i * 5000).toISOString();
    return `<trkpt lat="${lat.toFixed(7)}" lon="-3.7038"><ele>${600 + i}</ele><time>${time}</time></trkpt>`;
  });
  return `<?xml version="1.0"?><gpx version="1.1" creator="Open GPX Tracker"><trk><name>Prueba</name><type>running</type><trkseg>${pts.join("")}</trkseg></trk></gpx>`;
}

test("Importar recorrido: resumen, guardado con mapa y sin duplicados", async ({ page }) => {
  const start = new Date(Date.now() - 2 * 86400000);
  start.setUTCSeconds(0, 0);
  const file = { name: "carrera.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(gpx(start.toISOString())) };

  await page.goto("/actividad");
  await page.getByRole("link", { name: "Importar recorrido (GPX o TCX)" }).click();
  await expect(page.getByText("Graba con una app como Open GPX Tracker o Strava con la pantalla bloqueada, exporta el GPX y súbelo aquí")).toBeVisible();
  await page.locator("#track-files").setInputFiles(file);
  await expect(page.getByText("carrera.gpx")).toBeVisible();
  await expect(page.getByText("0,20 km · 1:40 · +18 m")).toBeVisible();
  // El deporte se deduce del archivo
  await expect(page.getByRole("group", { name: "Deporte" }).getByRole("button", { name: "Correr" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Guardar 1 actividad de correr" }).click();

  await expect(page).toHaveURL(/\/actividad\/[0-9a-f-]{36}\?nueva=1$/);
  await expect(page.getByText("Importada de un archivo")).toBeVisible();
  await expect(page.getByText("18 m", { exact: true })).toBeVisible();

  // Volver a importarlo: duplicado
  await page.goto("/actividad/importar");
  await page.locator("#track-files").setInputFiles(file);
  await expect(page.getByText(/Ya tienes esta actividad en Pulso/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Guardar 0 actividades/ })).toBeDisabled();
});
