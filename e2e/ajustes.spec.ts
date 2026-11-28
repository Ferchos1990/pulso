import { expect, test } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  getDisplayName,
  hasSupabase,
  logIn,
  userExists,
  type TestUser,
} from "./helpers/users";

test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Nombre inicial");
  await logIn(page, user);
  await page.goto("/ajustes");
});
test.afterEach(async () => {
  if (await userExists(user.id)) await deleteTestUser(user.id);
});

test("cambia el nombre y se guarda en profiles", async ({ page }) => {
  const name = page.getByLabel("Nombre", { exact: true });
  await expect(name).toHaveValue("Nombre inicial");
  await name.fill("Nombre cambiado");
  await page.getByRole("button", { name: "Guardar nombre" }).click();
  await expect(page.getByText("Nombre guardado.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Nombre cambiado");
  expect(await getDisplayName(user.id)).toBe("Nombre cambiado");
});

test("borra la cuenta solo tras escribir BORRAR", async ({ page }) => {
  await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
  const confirmButton = page.getByRole("button", { name: "Borrar definitivamente" });
  await expect(confirmButton).toBeDisabled();

  await page.getByLabel("Escribe BORRAR").fill("borrar");
  await expect(confirmButton).toBeDisabled();
  await page.getByLabel("Escribe BORRAR").fill("BORRAR");
  await confirmButton.click();

  await expect(page).toHaveURL(/\/login\?aviso=cuenta-borrada$/);
  await expect(page.getByText("Tu cuenta y todos tus datos se han borrado.")).toBeVisible();
  expect(await userExists(user.id)).toBe(false);
});

test("la ruta de borrado rechaza peticiones sin sesión o de otro origen", async ({ request, baseURL }) => {
  const sinSesion = await request.post("/api/cuenta/borrar", {
    data: { confirm: "BORRAR" },
    headers: { Origin: baseURL! },
  });
  expect(sinSesion.status()).toBe(401);

  const otroOrigen = await request.post("/api/cuenta/borrar", {
    data: { confirm: "BORRAR" },
    headers: { Origin: "https://evil.example" },
  });
  expect(otroOrigen.status()).toBe(403);
  expect(await userExists(user.id)).toBe(true);
});
