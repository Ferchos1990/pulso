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
  const allowed = /^\/(offline$|_next\/static\/|icons\/|splash\/|maplibre\/)/;
  expect(cached.filter((p) => !allowed.test(p))).toEqual([]);

  await context.setOffline(true);
  await page.goto("/comida").catch(() => undefined);
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await context.setOffline(false);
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
