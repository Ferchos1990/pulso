import { expect, test } from "@playwright/test";
import { hasSupabase } from "./helpers/users";

// Las pestañas solo se ven con sesión (usuario de prueba creado en auth.setup.ts).
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

// Tanda 4: sin pestaña Informes (cada sección tiene los suyos dentro). Metas: pestaña propia.
const TABS = ["Hoy", "Entrenar", "Actividad", "Comida", "Cuerpo", "Metas"];

test("la raíz redirige a /hoy y muestra las 6 pestañas", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/hoy$/);

  const nav = page.getByRole("navigation", { name: "Secciones" });
  for (const label of TABS) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Hoy" })).toHaveAttribute("aria-current", "page");
});

test("se puede navegar entre pestañas", async ({ page }) => {
  await page.goto("/hoy");
  const nav = page.getByRole("navigation", { name: "Secciones" });

  for (const label of TABS.slice(1)) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  }
});

test("las pestañas miden al menos 44 px de alto", async ({ page }) => {
  await page.goto("/hoy");
  const box = await page
    .getByRole("navigation", { name: "Secciones" })
    .getByRole("link", { name: "Entrenar" })
    .boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});
