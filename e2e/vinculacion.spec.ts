import { expect, test } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  getLink,
  hasLinkingFunctions,
  hasSupabase,
  logIn,
  makeProWithInvitation,
  type TestUser,
} from "./helpers/users";
import { totp } from "./helpers/totp";

test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let client: TestUser;
let pro: TestUser;
test.beforeEach(async ({ page }) => {
  test.skip(!(await hasLinkingFunctions()), "Aplica antes la migración 0006 (npx supabase db push)");
  client = await createTestUser("Cliente E2E");
  pro = await createTestUser("Entrenadora E2E");
  await logIn(page, client);
});
test.afterEach(async () => {
  await Promise.all([client && deleteTestUser(client.id), pro && deleteTestUser(pro.id)]);
});

test("un código no válido muestra un error en español", async ({ page }) => {
  await page.goto("/ajustes#profesionales");
  await page.getByLabel("Código de invitación").fill("ZZZZ1234");
  await page.getByRole("button", { name: "Vincular" }).click();
  await expect(page.getByText(/Revísalo/)).toBeVisible();

  await page.getByLabel("Código de invitación").fill("ABCD1234");
  await page.getByRole("button", { name: "Vincular" }).click();
  await expect(page.getByText(/no es válido, ya se ha usado o ha caducado/)).toBeVisible();
});

test("acepta el código, comparte solo Cuerpo, ve el historial y termina el vínculo", async ({ page }) => {
  const code = await makeProWithInvitation(pro.id);
  await page.goto("/ajustes#profesionales");
  await page.getByLabel("Código de invitación").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Vincular" }).click();

  // Pantalla de permisos: texto de docs/06 y los seis interruptores apagados.
  await expect(page.getByRole("heading", { name: "Entrenadora E2E quiere hacerte seguimiento en Pulso" })).toBeVisible();
  const switches = page.getByRole("switch");
  await expect(switches).toHaveCount(6);
  for (const s of await switches.all()) await expect(s).not.toBeChecked();

  await page.getByRole("switch", { name: /^Cuerpo/ }).check({ force: true });
  await page.getByRole("button", { name: "Guardar permisos" }).click();
  await expect(page.getByText("Permisos guardados.", { exact: false })).toBeVisible();
  expect(await getLink(client.id, pro.id)).toMatchObject({
    status: "active",
    share_body: true,
    share_training: false,
    share_nutrition: false,
    share_activity: false,
    can_assign_training: false,
    can_assign_nutrition: false,
  });

  await page.goto("/ajustes/consentimiento");
  await expect(page.getByText("Cuerpo: activado")).toBeVisible();

  await page.goto("/ajustes#profesionales");
  await page.getByRole("link", { name: /Entrenadora E2E/ }).click();
  await page.getByRole("button", { name: "Terminar el vínculo" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Terminar el vínculo" }).click();
  // La ficha (/ajustes/profesionales/…) ya cumple /\/ajustes/: esperamos a volver a Ajustes.
  await expect(page).toHaveURL(/\/ajustes#profesionales$/);
  await expect.poll(() => getLink(client.id, pro.id)).toMatchObject({ status: "revoked", share_body: false });

  await page.goto("/ajustes/consentimiento");
  await expect(page.getByText(/Vínculo terminado/)).toBeVisible();
});

test("el modo profesional pide las dos casillas y después la app de autenticación", async ({ page }) => {
  await page.goto("/ajustes/profesional");
  await page.getByLabel("Entrenador/a", { exact: true }).check();
  await page.getByLabel("Cualificación", { exact: true }).fill("TAFAD y certificación ISAK 1");
  await page.getByRole("button", { name: "Activar y configurar la seguridad" }).click();
  await expect(page.getByText("Debes aceptar el contrato de encargo para continuar.")).toBeVisible();

  await page.getByLabel(/Declaro que tengo la cualificación/).check();
  await page.getByLabel("He leído y acepto el contrato de encargo.").check();
  await page.getByRole("button", { name: "Activar y configurar la seguridad" }).click();
  await expect(page).toHaveURL(/\/pro\/seguridad$/);
  await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();

  // Sin MFA verificada no se entra en el panel ni en las invitaciones.
  await page.goto("/pro/invitar");
  await expect(page).toHaveURL(/\/pro\/seguridad$/);

  // Recargar no deja altas a medias que bloqueen (antes: "No hemos podido preparar…").
  await page.reload();
  await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();

  // Código incorrecto: error junto al campo.
  await page.getByLabel("Código de 6 números").fill("000000");
  await page.getByRole("button", { name: "Activar" }).click();
  await expect(page.getByText(/no es correcto o ha caducado/)).toBeVisible();

  // Código bueno, calculado con la clave como lo haría la app del móvil.
  const secret = (await page.locator("code").first().innerText()).trim();
  await page.getByLabel("Código de 6 números").fill(totp(secret));
  await page.getByRole("button", { name: "Activar" }).click();
  await expect(page).toHaveURL(/\/pro$/);
});
