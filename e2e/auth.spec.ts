import { expect, test } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  getAdultConfirmedAt,
  hasSupabase,
  logIn,
  type TestUser,
} from "./helpers/users";

// Estos tests empiezan sin sesión.
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

test("sin sesión, la app redirige a /login", async ({ page }) => {
  for (const path of ["/", "/hoy", "/ajustes"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
});

test("el registro valida contraseña de 10 caracteres y la casilla de mayor de edad", async ({ page }) => {
  await page.goto("/registro");
  const adult = page.getByRole("checkbox", { name: "Confirmo que soy mayor de 18 años." });
  await expect(adult).not.toBeChecked();

  await page.getByLabel("Nombre").fill("Ana");
  await page.getByLabel("Email").fill("ana@example.com");
  await page.getByLabel("Contraseña").fill("corta");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  await expect(page.getByText("La contraseña debe tener al menos 10 caracteres.")).toBeVisible();
  await expect(page.getByText("Debes confirmar que eres mayor de 18 años.")).toBeVisible();
  // Conserva el email escrito tras el error.
  await expect(page.getByLabel("Email")).toHaveValue("ana@example.com");
  await expect(page).toHaveURL(/\/registro$/);
});

test.describe("con un usuario de prueba", () => {
  let user: TestUser;
  test.beforeEach(async () => {
    user = await createTestUser();
  });
  test.afterEach(async () => {
    await deleteTestUser(user.id);
  });

  test("guarda la constancia de mayoría de edad al crear la cuenta", async () => {
    expect(await getAdultConfirmedAt(user.id)).not.toBeNull();
  });

  test("contraseña incorrecta muestra un error en español", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Contraseña").fill("no-es-la-contraseña");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Email o contraseña incorrectos.")).toBeVisible();
  });

  test("entra, va a /hoy y desde /login vuelve a /hoy; al cerrar sesión vuelve a /login", async ({ page }) => {
    await logIn(page, user);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/hoy$/);

    await page.getByRole("link", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/hoy");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("el enlace mágico no revela si la cuenta existe", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("tab", { name: "Con enlace por email" }).click();
    // Email que no existe: no se envía nada (shouldCreateUser: false) y el mensaje es el mismo.
    await page.getByLabel("Email").fill("no-existe-e2e@example.com");
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByText(/Si hay una cuenta con ese email/)).toBeVisible();
  });
});
