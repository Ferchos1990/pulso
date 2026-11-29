import { expect, test } from "@playwright/test";

// La PWA usa la sesión del usuario de prueba (proyectos iphone y escritorio).
test("el service worker muestra la página sin conexión y solo guarda archivos estáticos", async ({ page, context }) => {
  await page.goto("/hoy");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Espera a que el service worker esté activo y controle la página.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
  });
  // Visita otras pantallas con datos de salud para comprobar que no se guardan.
  await page.goto("/cuerpo");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) urls.push(new URL(req.url).pathname);
    }
    return urls;
  });
  expect(cached).toContain("/offline");
  // Única excepción (tanda 4): la copia de Entrenar y de la sesión para entrenar sin cobertura.
  const allowed = /^\/(offline$|_next\/static\/|icons\/|splash\/|maplibre\/|entrenar$|entrenar\/sesion$)/;
  expect(cached.filter((p) => !allowed.test(p))).toEqual([]);

  await context.setOffline(true);
  await page.goto("/comida").catch(() => undefined);
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await context.setOffline(false);
});

test("entreno sin cobertura: empezar, anotar y terminar sin red; se sincroniza al volver", async ({ page, context }) => {
  await page.goto("/entrenar");
  await expect(page.getByRole("heading", { name: "Rutinas" })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
  });
  // La app guarda la copia de Entrenar unos segundos después de abrirse.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const c = await caches.open("pulso-entreno");
          return (await c.keys()).map((r) => new URL(r.url).pathname).sort();
        }),
      { timeout: 20_000 },
    )
    .toEqual(["/entrenar", "/entrenar/sesion"]);

  await context.setOffline(true);
  await page.goto("/entrenar");
  await expect(page.getByRole("heading", { name: "Rutinas" })).toBeVisible();
  await page.getByRole("button", { name: "Entreno libre" }).click();
  await expect(page).toHaveURL(/\/entrenar\/sesion$/);
  await page.getByRole("button", { name: "Añadir ejercicio" }).click();
  const dialog = page.getByRole("dialog", { name: "Elegir ejercicio" });
  await dialog.getByLabel("Buscar ejercicio").fill("press banca");
  await dialog.getByRole("button", { name: /^Press banca/ }).first().click();
  const bench = page.getByRole("region", { name: "Press banca" });
  await bench.getByLabel("Kilos serie 1").fill("60");
  await bench.getByLabel("Repeticiones serie 1").fill("8");
  await bench.getByRole("button", { name: "Marcar serie 1 hecha" }).click();
  await page.getByRole("button", { name: "Terminar" }).click();
  await expect(page.getByRole("button", { name: /Pendiente de sincronizar · 1 entreno/ })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByRole("button", { name: /Pendiente de sincronizar/ })).toBeHidden({ timeout: 20_000 });
  await page.goto("/entrenar");
  await expect(page.getByRole("link", { name: /Entreno libre/ }).first()).toBeVisible();
  // Limpieza: borra el entreno de prueba.
  await page.getByRole("link", { name: /Entreno libre/ }).first().click();
  await page.getByRole("button", { name: "Borrar entreno" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Borrar/ }).click();
  await expect(page).toHaveURL(/\/entrenar$/);
});

test("el manifest y los iconos de la PWA están publicados", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Pulso", display: "standalone", start_url: "/hoy" });
  for (const icon of manifest.icons as { src: string }[]) {
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
  expect((await request.get("/icons/apple-touch-icon.png")).ok()).toBe(true);
  expect((await request.get("/splash/splash-1179x2556.png")).ok()).toBe(true);
});
