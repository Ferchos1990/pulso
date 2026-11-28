import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, hasSupabase, logIn, type TestUser } from "./helpers/users";

// Cada test con su propio usuario de prueba en pulso-dev (datos ficticios).
test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!hasSupabase, "Necesita las claves de Supabase en .env.local");

let user: TestUser;
test.beforeEach(async ({ page }) => {
  user = await createTestUser("Cuerpo E2E");
  await logIn(page, user);
});
test.afterEach(async () => {
  await deleteTestUser(user.id);
});

test("registra peso y medidas con pliegues, el aviso desaparece, edita y borra", async ({ page }) => {
  // Sin registros: aviso en Hoy que lleva a Cuerpo con el formulario abierto
  await page.goto("/hoy");
  await page.getByRole("link", { name: /Toca pesarte y registrar medidas/ }).click();
  await expect(page).toHaveURL(/\/cuerpo/);
  const full = page.getByRole("dialog", { name: "Registrar peso y medidas" });
  await expect(full).toBeVisible();
  await full.press("Escape");

  // Registrar peso
  await page.getByRole("button", { name: "Registrar peso", exact: true }).click();
  const weight = page.getByRole("dialog", { name: "Registrar peso" });
  await weight.getByLabel("Peso (kg)").fill("80,4");
  await weight.getByRole("button", { name: "Guardar" }).click();
  await expect(weight).toBeHidden();
  await expect(page.getByRole("region", { name: "Último peso" }).getByText("80,4")).toBeVisible();
  // Queda el aviso de medidas
  await expect(page.getByRole("button", { name: /Toca registrar medidas/ })).toBeVisible();

  // Registrar medidas: cintura y dos pliegues (la suma se calcula sola)
  await page.getByRole("button", { name: "Registrar medidas", exact: true }).click();
  const meas = page.getByRole("dialog", { name: "Registrar medidas" });
  await meas.getByLabel("Cintura (cm)").fill("84");
  await meas.getByLabel("Tricipital").fill("10,5");
  await meas.getByLabel("Abdominal").fill("20");
  await expect(meas.getByText("30,5 mm")).toBeVisible();
  await meas.getByRole("button", { name: "Guardar" }).click();
  await expect(meas).toBeHidden();
  await expect(page.getByRole("button", { name: /Toca/ })).toHaveCount(0);

  // Mini gráficos y pliegues
  await expect(page.getByRole("region", { name: "Suma de pliegues" }).getByText("30,5 mm", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tus pliegues" })).toBeVisible();

  // Seguimiento por meses
  await page.getByRole("button", { name: "Por meses" }).click();
  await expect(page.getByRole("heading", { name: "Seguimiento mensual" })).toBeVisible();
  await expect(page.getByRole("table")).toContainText("80,4 kg");

  // Editar el registro de medidas y borrarlo
  await page.getByRole("button", { name: /Cintura 84,0 cm/ }).click();
  const edit = page.getByRole("dialog", { name: "Editar registro" });
  await expect(edit.getByLabel("Cintura (cm)")).toHaveValue("84");
  await edit.getByLabel("Cintura (cm)").fill("83,5");
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(edit).toBeHidden();
  await page.getByRole("button", { name: /Cintura 83,5 cm/ }).click();
  await page.getByRole("dialog", { name: "Editar registro" }).getByRole("button", { name: "Borrar registro" }).click();
  await page.getByRole("dialog", { name: "¿Borrar este registro?" }).getByRole("button", { name: "Borrar registro" }).click();
  await expect(page.getByRole("button", { name: /Cintura 83,5 cm/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Toca registrar medidas/ })).toBeVisible();

  // Frecuencia: sin aviso para las medidas
  await page.getByRole("group", { name: "Aviso de medidas" }).getByRole("button", { name: "Sin aviso" }).click();
  await expect(page.getByRole("button", { name: /Toca registrar medidas/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("group", { name: "Aviso de medidas" }).getByRole("button", { name: "Sin aviso" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
