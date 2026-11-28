import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/**
 * Usuarios de prueba en pulso-dev (datos ficticios). Usa la clave secreta:
 * esto es un script de administración que solo corre en tu ordenador o en CI.
 */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan las claves de Supabase en .env.local para los tests e2e");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const hasSupabase = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
);

export type TestUser = { id: string; email: string; password: string; name: string };

/** Crea un usuario ya confirmado (sin enviar emails). */
export async function createTestUser(name = "Prueba E2E"): Promise<TestUser> {
  const email = `e2e-${randomUUID().slice(0, 8)}@example.com`;
  const password = randomBytes(12).toString("base64url");
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name, adult_confirmed: true },
  });
  if (error || !data.user) throw new Error(`No se pudo crear el usuario de prueba: ${error?.message}`);
  return { id: data.user.id, email, password, name };
}

export async function deleteTestUser(id: string) {
  await admin().auth.admin.deleteUser(id);
}

export async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  return data.users.find((u) => u.email === email)?.id ?? null;
}

export async function userExists(id: string): Promise<boolean> {
  const { data } = await admin().auth.admin.getUserById(id);
  return Boolean(data.user);
}

export async function getDisplayName(id: string): Promise<string | null> {
  const { data } = await admin().from("profiles").select("display_name").eq("id", id).single();
  return (data as { display_name: string } | null)?.display_name ?? null;
}

export async function getAdultConfirmedAt(id: string): Promise<string | null> {
  const { data } = await admin().from("profiles").select("adult_confirmed_at").eq("id", id).single();
  return (data as { adult_confirmed_at: string | null } | null)?.adult_confirmed_at ?? null;
}

export async function logIn(page: Page, user: TestUser) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Contraseña").fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/hoy$/);
}

/** true si el proyecto ya tiene la migración 0005 (función import_v1_rows). */
export async function hasImportFunction(): Promise<boolean> {
  // Con la clave secreta no hay usuario: la función existe si responde "Sin sesión".
  const { error } = await admin().rpc("import_v1_rows", { p_kind: "meal_marks", p_rows: [] });
  return !!error && error.code !== "PGRST202";
}

/** Cuántas filas tiene el usuario en una tabla (para comprobar la importación). */
export async function countRows(table: "workouts" | "food_entries" | "body_measurements" | "activities" | "routines", userId: string) {
  const col = table === "routines" ? "owner_id" : "user_id";
  const { count, error } = await admin().from(table).select("*", { count: "exact", head: true }).eq(col, userId);
  if (error) throw error;
  return count ?? 0;
}
