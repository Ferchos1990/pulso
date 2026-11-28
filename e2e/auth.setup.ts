import { writeFileSync, mkdirSync } from "node:fs";
import { test as setup } from "@playwright/test";
import { createTestUser, hasSupabase, logIn } from "./helpers/users";

const SIGNED_IN = "e2e/.auth/user.json";

setup("entrar con un usuario de prueba", async ({ page }) => {
  mkdirSync("e2e/.auth", { recursive: true });
  if (!hasSupabase) {
    // Sin claves (p. ej. CI sin secretos): sesión vacía; los tests con sesión se saltan.
    writeFileSync(SIGNED_IN, JSON.stringify({ cookies: [], origins: [] }));
    return;
  }
  // Usuario de solo lectura para las pestañas; se borra en auth.teardown.ts.
  const user = await createTestUser("Usuario pestañas");
  writeFileSync("e2e/.auth/user-id.txt", user.id);
  await logIn(page, user);
  await page.context().storageState({ path: SIGNED_IN });
});
