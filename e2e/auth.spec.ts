import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { LEGAL_VERSION } from "../src/lib/legal";
import {
  createTestUser,
  deleteTestUser,
  findUserIdByEmail,
  getAdultConfirmedAt,
  getDisplayName,
  getTermsAcceptance,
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
  await expect(page.getByText("Debes aceptar las condiciones de uso y la política de privacidad.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /acepto las Condiciones de uso/ })).not.toBeChecked();
  // Conserva el email escrito tras el error.
  await expect(page.getByLabel("Email")).toHaveValue("ana@example.com");
  await expect(page).toHaveURL(/\/registro$/);
});

test("el registro entra directamente en /hoy y guarda nombre y mayoría de edad", async ({ page }) => {
  const email = `e2e-${randomUUID().slice(0, 8)}@example.com`;
  try {
    await page.goto("/registro");
    await page.getByLabel("Nombre").fill("Registro E2E");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill("contraseña-de-prueba");
    await page.getByRole("checkbox", { name: "Confirmo que soy mayor de 18 años." }).check();
    await page.getByRole("checkbox", { name: /acepto las Condiciones de uso/ }).check();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/hoy$/);

    const id = await findUserIdByEmail(email);
    expect(id).not.toBeNull();
    expect(await getDisplayName(id!)).toBe("Registro E2E");
    expect(await getAdultConfirmedAt(id!)).not.toBeNull();
    expect(await getTermsAcceptance(id!)).toEqual({ accepted: true, version: LEGAL_VERSION });
  } finally {
    const id = await findUserIdByEmail(email);
    if (id) await deleteTestUser(id);
  }
});

test("la pantalla de entrar no muestra enlace mágico ni recuperar contraseña", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText(/enlace por email/i)).toHaveCount(0);
  await expect(page.getByText(/olvidado tu contraseña/i)).toHaveCount(0);
});

test("las páginas legales se ven sin sesión, marcadas como borrador", async ({ page }) => {
  for (const path of ["/legal/privacidad", "/legal/condiciones", "/legal/profesionales", "/legal/cookies"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByText("Borrador pendiente de revisión.")).toBeVisible();
  }
  await page.goto("/legal/contrato-encargo");
  await expect(page).toHaveURL(/\/legal\/profesionales$/);
});

test("la recuperación de contraseña está desactivada por defecto", async ({ page }) => {
  const res = await page.goto("/recuperar");
  expect(res?.status()).toBe(404);
});

test("la página sin conexión es pública y las cabeceras de seguridad están puestas", async ({ page }) => {
  const res = await page.goto("/offline");
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  const h = res!.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["permissions-policy"]).toContain("geolocation=(self)");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test.describe("con un usuario de prueba", () => {
  let user: TestUser;
  test.beforeEach(async () => {
    user = await createTestUser();
  });
  test.afterEach(async () => {
    await deleteTestUser(user.id);
  });

  test("registrarse con un email ya usado muestra un error en español", async ({ page }) => {
    await page.goto("/registro");
    await page.getByLabel("Nombre").fill("Otra persona");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Contraseña").fill("contraseña-de-prueba");
    await page.getByRole("checkbox", { name: "Confirmo que soy mayor de 18 años." }).check();
    await page.getByRole("checkbox", { name: /acepto las Condiciones de uso/ }).check();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Ya existe una cuenta con ese email. Entra con tu contraseña.")).toBeVisible();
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
});
