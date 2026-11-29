import { expect, test, type Page } from "@playwright/test";
import { hasSupabase } from "./helpers/users";

/*
 * Medición de velocidad (no es un test de aceptación): PERF=1 npm run test:e2e -- velocidad --project=iphone
 * Mide, en la compilación de producción, cuánto tarda cada pestaña desde el toque hasta que su
 * contenido está en pantalla (sin «Cargando…» ni esqueletos). Primera visita y vuelta a la pestaña.
 */
test.skip(!hasSupabase || !process.env.PERF, "Solo con PERF=1 y claves de Supabase");

const TABS = ["Entrenar", "Actividad", "Comida", "Cuerpo", "Informes", "Hoy"];

async function tap(page: Page, label: string): Promise<number> {
  // Todo dentro de la página: clic y comprobación en cada fotograma del título y del contenido
  // real (sin «Cargando…» ni esqueletos). Así no medimos la latencia de Playwright.
  const ms = await page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const link = [...document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Secciones"] a')].find(
          (a) => a.textContent?.trim() === name,
        );
        if (!link) return reject(new Error(`No hay pestaña ${name}`));
        const t0 = performance.now();
        link.click();
        const check = () => {
          const main = [...document.querySelectorAll("main")].find((m) => m.getClientRects().length > 0 && m.querySelector("h1"));
          const ok =
            main?.querySelector("h1")?.textContent?.trim() === name &&
            !/(^|\n)Cargando…/.test(main.innerText) &&
            main.querySelector("[data-skeleton]") === null;
          if (ok) resolve(Math.round(performance.now() - t0));
          else if (performance.now() - t0 > 15_000) reject(new Error(`Tiempo agotado en ${name}`));
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      }),
    label,
  );
  await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
  return ms;
}

test("tiempos de cambio de pestaña", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/hoy");
  await expect(page.getByRole("heading", { level: 1, name: "Hoy" })).toBeVisible();
  await page.waitForTimeout(2500); // deja que termine la precarga en segundo plano

  const rows: { tab: string; first: number; again: number }[] = [];
  const first: Record<string, number> = {};
  for (const t of TABS) first[t] = await tap(page, t);
  await page.waitForTimeout(1000);
  for (const t of TABS) rows.push({ tab: t, first: first[t]!, again: await tap(page, t) });

  const avg = (k: "first" | "again") => Math.round(rows.reduce((s, r) => s + r[k], 0) / rows.length);
  console.log("\nPestaña      1ª visita   Vuelta");
  for (const r of rows) console.log(`${r.tab.padEnd(12)} ${String(r.first).padStart(6)} ms ${String(r.again).padStart(6)} ms`);
  console.log(`${"Media".padEnd(12)} ${String(avg("first")).padStart(6)} ms ${String(avg("again")).padStart(6)} ms`);
});

test("tiempo de guardado de una comida (se ve vs. guardada en el servidor)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/comida");
  const lunch = page.getByRole("region", { name: "Comida", exact: true });
  const rows: { visible: number; saved: number }[] = [];
  for (let i = 0; i < 3; i++) {
    await lunch.getByRole("button", { name: "Añadir a comida" }).click();
    const sheet = page.getByRole("dialog", { name: "Añadir a comida" });
    await sheet.getByRole("tab", { name: "Añadir rápido" }).click();
    await sheet.getByLabel("Nombre").fill(`Medición ${i}`);
    await sheet.getByLabel("Calorías (kcal)").fill("100");
    const submit = sheet.getByRole("button", { name: "Añadir a comida" });
    await submit.hover();
    // Clic y cronómetro dentro de la página: cuándo aparece y cuándo deja de estar «guardando».
    const r = await submit.evaluate(
      (btn, name) =>
        new Promise<{ visible: number; saved: number }>((resolve) => {
          const t0 = performance.now();
          let visible = 0;
          (btn as HTMLButtonElement).click();
          const check = () => {
            const row = [...document.querySelectorAll("main li button")].find((b) => b.textContent?.includes(name));
            if (row && !visible) visible = performance.now() - t0;
            if (row && row.getAttribute("aria-busy") !== "true") return resolve({ visible: Math.round(visible), saved: Math.round(performance.now() - t0) });
            requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        }),
      `Medición ${i}`,
    );
    rows.push(r);
  }
  console.log("\nGuardar comida   Se ve      Guardada");
  rows.forEach((r, i) => console.log(`Intento ${i + 1}      ${String(r.visible).padStart(5)} ms ${String(r.saved).padStart(7)} ms`));
});
