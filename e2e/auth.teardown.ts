import { existsSync, readFileSync, rmSync } from "node:fs";
import { test as teardown } from "@playwright/test";
import { deleteTestUser, hasSupabase } from "./helpers/users";

teardown("borrar el usuario de prueba", async () => {
  const idFile = "e2e/.auth/user-id.txt";
  if (hasSupabase && existsSync(idFile)) {
    await deleteTestUser(readFileSync(idFile, "utf8").trim());
  }
  rmSync("e2e/.auth", { recursive: true, force: true });
});
