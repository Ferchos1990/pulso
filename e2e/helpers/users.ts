import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/**
 * Usuarios de prueba en pulso-dev (datos ficticios). Usa la clave secreta:
 * esto es un script de administración que solo corre en tu ordenador o en CI.
 *
 * pulso-dev tiene usuarios reales de prueba (conocidos de Fernando): los tests solo crean y
 * borran usuarios con email "test+…@example.com", y el borrado se niega a tocar cualquier otro.
 *
 * Limpieza en tres capas: cada spec borra su usuario en afterEach; global-teardown.ts borra al
 * final todos los usuarios de esta ejecución (aunque fallen tests); global-setup.ts borra al
 * empezar los que dejaran ejecuciones cortadas (Ctrl+C, cuelgues) hace más de 2 horas.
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

export const TEST_EMAIL_PREFIX = "test+";
export const TEST_EMAIL_DOMAIN = "@example.com";

/** true solo para emails de usuarios de prueba: "test+…@example.com". */
export function isTestEmail(email: string | null | undefined): boolean {
  const e = (email ?? "").toLowerCase();
  return e.startsWith(TEST_EMAIL_PREFIX) && e.endsWith(TEST_EMAIL_DOMAIN);
}

/** Email único para un usuario de prueba: siempre "test+…@example.com". */
export function testEmail(): string {
  return `${TEST_EMAIL_PREFIX}e2e-${randomUUID().slice(0, 8)}${TEST_EMAIL_DOMAIN}`;
}

/** Identificador de esta ejecución de Playwright (lo fija playwright.config.ts). */
function runId(): string {
  return process.env.PULSO_E2E_RUN ?? "sin-ejecucion";
}

export type TestUser = { id: string; email: string; password: string; name: string };

/** Crea un usuario ya confirmado (sin enviar emails), marcado con la ejecución actual. */
export async function createTestUser(name = "Prueba E2E"): Promise<TestUser> {
  const email = testEmail();
  const password = randomBytes(12).toString("base64url");
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name, adult_confirmed: true, e2e_run: runId() },
  });
  if (error || !data.user) throw new Error(`No se pudo crear el usuario de prueba: ${error?.message}`);
  return { id: data.user.id, email, password, name };
}

/** Borra un usuario de prueba y, en cascada, todos sus datos. Nunca toca usuarios reales. */
export async function deleteTestUser(id: string | null | undefined) {
  if (!id) return;
  const db = admin();
  const { data } = await db.auth.admin.getUserById(id);
  if (!data.user) return;
  if (!isTestEmail(data.user.email)) {
    throw new Error(`Me niego a borrar un usuario que no es de prueba (${id})`);
  }
  const { error } = await db.auth.admin.deleteUser(id);
  if (error) throw new Error(`No se pudo borrar el usuario de prueba ${id}: ${error.message}`);
}

/** Todos los usuarios de prueba ("test+…@example.com") del proyecto. */
async function listTestUsers() {
  const db = admin();
  const found: { id: string; created_at: string; run: string | null }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      if (isTestEmail(u.email)) {
        found.push({ id: u.id, created_at: u.created_at, run: (u.user_metadata?.e2e_run as string) ?? null });
      }
    }
    if (data.users.length < 1000) break;
  }
  return found;
}

/**
 * Borra usuarios de prueba: los de esta ejecución (`thisRun`) o los creados hace más de
 * `olderThanMs` (ejecuciones cortadas). Devuelve cuántos ha borrado.
 */
export async function sweepTestUsers(opts: { thisRun?: boolean; olderThanMs?: number }): Promise<number> {
  const now = Date.now();
  const targets = (await listTestUsers()).filter(
    (u) =>
      (opts.thisRun && u.run === runId()) ||
      (opts.olderThanMs !== undefined && now - new Date(u.created_at).getTime() > opts.olderThanMs),
  );
  for (const u of targets) await deleteTestUser(u.id);
  return targets.length;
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

/** true si el proyecto ya tiene la migración 0006 (función my_professionals). */
export async function hasLinkingFunctions(): Promise<boolean> {
  const { error } = await admin().rpc("my_professionals");
  return !error || error.code !== "PGRST202";
}

/**
 * Da de alta a un usuario de prueba como profesional y le crea un código de invitación.
 * (En la app el código sale de create_invitation, que exige MFA; aquí lo prepara el script de administración.)
 */
export async function makeProWithInvitation(proId: string): Promise<string> {
  const db = admin();
  const { error: e1 } = await db.from("professional_profiles").insert({
    user_id: proId,
    kind: "trainer",
    qualifications: "Grado en CAFYD (prueba)",
    dpa_version: "v1",
    dpa_accepted_at: new Date().toISOString(),
  });
  if (e1) throw e1;
  const code = randomBytes(4).toString("hex").toUpperCase();
  const { error: e2 } = await db.from("invitations").insert({ pro_id: proId, code });
  if (e2) throw e2;
  return code;
}

/** Permisos actuales del vínculo cliente ↔ profesional (para comprobar lo que guarda la base de datos). */
export async function getLink(clientId: string, proId: string) {
  const { data } = await admin()
    .from("client_links")
    .select("status, share_training, share_nutrition, share_body, share_activity, can_assign_training, can_assign_nutrition")
    .eq("client_id", clientId)
    .eq("pro_id", proId)
    .maybeSingle();
  return data as Record<string, string | boolean> | null;
}

export async function getTermsAcceptance(id: string) {
  const { data } = await admin().from("profiles").select("terms_accepted_at, terms_version").eq("id", id).single();
  const row = data as { terms_accepted_at: string | null; terms_version: string | null } | null;
  return { accepted: Boolean(row?.terms_accepted_at), version: row?.terms_version ?? null };
}
