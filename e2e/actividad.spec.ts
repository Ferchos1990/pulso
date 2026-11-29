import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Cada test con su propio usuario de prueba en pulso-dev (datos ficticios).
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Actividad E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user?.id);
});

/** Día de Madrid desplazado `offset` días, "yyyy-MM-dd". */
function madridDay(offset = 0): string {
  const d = new Date(Date.now() + offset * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d);
}

test("registra una actividad de ayer a mano, aparece en Hoy, se edita y se borra", async ({ page }) => {
  await page.goto("/actividad");
  await page.getByRole("button", { name: "Bici" }).click();
  // El GPS es la opción principal; el registro manual, la alternativa («Sin GPS»).
  await expect(page.getByRole("button", { name: "Empezar con GPS" })).toBeVisible();
  await page.getByRole("button", { name: "Sin GPS" }).click();
  const sheet = page.getByRole("dialog", { name: "Registrar actividad" });
  await expect(sheet.getByLabel("Deporte")).toHaveValue("bike");
  await sheet.getByLabel("Fecha").fill(madridDay(-1));
  await sheet.getByLabel("Hora").fill("10:00");
  await sheet.getByLabel("Duración (min)").fill("60");
  await sheet.getByLabel("Distancia (km)").fill("30");
  await sheet.getByRole("button", { name: "Guardar actividad" }).click();

  // Detalle con ritmo en km/h y kcal estimadas (MET 7,5 × 75 kg × 1 h)
  await expect(page).toHaveURL(/\/actividad\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Bici" })).toBeVisible();
  await expect(page.getByText("30,00")).toBeVisible();
  await expect(page.getByText("30,0", { exact: true })).toBeVisible();
  await expect(page.getByText(/~563 kcal estimadas/)).toBeVisible();

  // Notas
  await page.getByLabel("Notas").fill("Ruta por la costa");
  await page.getByRole("button", { name: "Guardar notas" }).click();
  await expect(page.getByText("Notas guardadas.")).toBeVisible();

  // Editar la distancia
  await page.getByRole("button", { name: "Editar fecha, duración y distancia" }).click();
  const edit = page.getByRole("dialog", { name: "Editar actividad" });
  await expect(edit.getByLabel("Notas")).toHaveValue("Ruta por la costa");
  await edit.getByLabel("Distancia (km)").fill("35");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText("35,00")).toBeVisible();

  // En Hoy: semana, calendario y «Lo último»
  await page.goto("/hoy");
  await expect(page.getByRole("link", { name: /Bici.*35,00 km/ })).toBeVisible();
  const yesterday = madridDay(-1);
  if (yesterday.slice(0, 7) === madridDay().slice(0, 7)) {
    const cal = page.getByRole("region", { name: "Calendario" });
    await cal.getByRole("button", { name: /con actividad/ }).click();
    const day = page.getByRole("dialog");
    await expect(day.getByRole("link", { name: /Bici/ })).toBeVisible();
    // «Añadir otra actividad este día» abre el registro con esa fecha
    await day.getByRole("link", { name: "Añadir otra actividad este día" }).click();
    const reg = page.getByRole("dialog", { name: "Registrar actividad" });
    await expect(reg.getByLabel("Fecha")).toHaveValue(yesterday);
    await reg.press("Escape");
  }

  // Borrar desde el historial
  await page.goto("/actividad");
  await page.getByRole("link", { name: /Bici/ }).click();
  await page.getByRole("button", { name: "Borrar actividad" }).click();
  await page.getByRole("dialog", { name: "¿Borrar esta actividad?" }).getByRole("button", { name: "Borrar actividad" }).click();
  await expect(page).toHaveURL(/\/actividad$/);
  await expect(page.getByText("Elige un deporte y pulsa «Empezar con GPS» (o «Sin GPS») para anotar tu primera actividad.")).toBeVisible();
});

test("graba una salida con GPS, con pausa y un bloqueo, y la guarda con su recorrido", async ({ page, context }) => {
  test.setTimeout(90_000);
  // Las cabeceras de seguridad (CSP) no deben bloquear nada: ni Supabase, ni el mapa, ni su worker.
  const cspViolations: string[] = [];
  page.on("console", (msg) => {
    if (/Content[- ]Security[- ]Policy/i.test(msg.text())) cspViolations.push(msg.text());
  });
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 41.38, longitude: 2.17, accuracy: 5 });
  await page.goto("/actividad");
  await page.getByRole("button", { name: "Correr" }).click();
  await page.getByRole("button", { name: "Empezar con GPS" }).click();
  // Aviso breve antes de grabar
  const notice = page.getByRole("dialog", { name: "Antes de empezar" });
  await expect(notice.getByText(/Mantén Pulso abierto y la pantalla encendida mientras grabas/)).toBeVisible();
  await notice.getByRole("button", { name: "Empezar a grabar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Correr" })).toBeVisible();
  await expect(page.getByText(/GPS ±5 m/)).toBeVisible();

  // Avanza hacia el norte ~11 m cada 2 s
  for (let i = 1; i <= 5; i++) {
    await page.waitForTimeout(2000);
    await context.setGeolocation({ latitude: 41.38 + i * 0.0001, longitude: 2.17, accuracy: 5 });
  }
  await expect(page.getByText(/^0,0[5-6]$/)).toBeVisible();

  // Pausa: el salto durante la pausa no suma distancia
  await page.getByRole("button", { name: "Pausar" }).click();
  await context.setGeolocation({ latitude: 41.39, longitude: 2.17, accuracy: 5 });
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Reanudar" }).click();
  await context.setGeolocation({ latitude: 41.3901, longitude: 2.17, accuracy: 5 });
  await page.waitForTimeout(2500);
  await context.setGeolocation({ latitude: 41.3902, longitude: 2.17, accuracy: 5 });
  await page.waitForTimeout(1000);

  // Bloqueo del iPhone (simulado ocultando la página 21 s): el salto de ~1 km no suma distancia.
  const setVisibility = (state: "hidden" | "visible") =>
    page.evaluate((st) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => st });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await setVisibility("hidden");
  await context.setGeolocation({ latitude: 41.4, longitude: 2.17, accuracy: 5 });
  await page.waitForTimeout(21_500);
  await setVisibility("visible");
  await expect(page.getByText(/GPS cortado durante/)).toBeVisible();
  await context.setGeolocation({ latitude: 41.4001, longitude: 2.17, accuracy: 5 });
  await page.waitForTimeout(1500);
  await context.setGeolocation({ latitude: 41.4002, longitude: 2.17, accuracy: 5 });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Entendido" }).click();
  await expect(page.getByText(/GPS cortado durante/)).toHaveCount(0);

  await page.getByRole("button", { name: "Terminar" }).click();
  await expect(page).toHaveURL(/\/actividad\/[0-9a-f-]{36}\?nueva=1$/);
  await expect(page.getByText("Actividad guardada.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Mapa del recorrido" })).toBeVisible();
  await expect(page.getByRole("link", { name: "OpenStreetMap" })).toBeVisible();
  // 5 × ~11 m + ~11 m tras reanudar + ~11 m tras el bloqueo ≈ 0,08 km (sin la pausa ni el hueco)
  await expect(page.getByText(/^0,0[7-8]$/)).toBeVisible();
  // Espera a que el mapa haya pintado las teselas antes de revisar la consola.
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(cspViolations).toEqual([]);
});
