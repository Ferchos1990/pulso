/**
 * Modo profesional y vinculación (docs/01 · Vinculación, docs/04, docs/06 · Textos base).
 * Lógica pura: textos de permisos, estado de invitaciones y mensajes de error de las RPC.
 */

/** Versión vigente del contrato de encargo del tratamiento (se guarda en dpa_version). */
export const DPA_VERSION = "v1";

/** Días que dura un código de invitación (lo fija create_invitation en la base de datos). */
export const INVITATION_DAYS = 14;

export const PRO_KINDS = ["trainer", "dietitian", "both"] as const;
export type ProKind = (typeof PRO_KINDS)[number];

export const PRO_KIND_LABELS: Record<ProKind, string> = {
  trainer: "Entrenador/a",
  dietitian: "Dietista-nutricionista",
  both: "Entrenador/a y dietista-nutricionista",
};

export function proKindLabel(kind: string | null | undefined): string {
  return kind && kind in PRO_KIND_LABELS ? PRO_KIND_LABELS[kind as ProKind] : "Profesional";
}

/** Los seis permisos de client_links, en el orden de la pantalla de permisos. */
export const PERMISSION_KEYS = [
  "share_training",
  "share_nutrition",
  "share_body",
  "share_activity",
  "can_assign_training",
  "can_assign_nutrition",
] as const;
export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type Permissions = Record<PermissionKey, boolean>;

/** Textos de docs/06 (pantalla de permisos). */
export const PERMISSION_TEXTS: Record<PermissionKey, { label: string; description?: string }> = {
  share_training: { label: "Entrenamiento", description: "Tus rutinas, entrenos, series, pesos y RPE." },
  share_nutrition: { label: "Nutrición", description: "Lo que comes, tus objetivos y tu cumplimiento del plan." },
  share_body: {
    label: "Cuerpo",
    description: "Peso, medidas, % graso y pliegues. También podrá registrar mediciones que te haga en consulta.",
  },
  share_activity: { label: "Actividades", description: "Tus salidas (correr, remo, bici…) y sus recorridos." },
  can_assign_training: { label: "Puede asignarme rutinas" },
  can_assign_nutrition: { label: "Puede fijar mis objetivos y mi plan de comidas" },
};

/** Todos los permisos apagados (estado por defecto, docs/01). */
export const NO_PERMISSIONS: Permissions = {
  share_training: false,
  share_nutrition: false,
  share_body: false,
  share_activity: false,
  can_assign_training: false,
  can_assign_nutrition: false,
};

/** Extrae los seis permisos de una fila (client_links o my_professionals). */
export function pickPermissions(row: Partial<Record<PermissionKey, boolean | null>>): Permissions {
  const out = { ...NO_PERMISSIONS };
  for (const k of PERMISSION_KEYS) out[k] = row[k] === true;
  return out;
}

/** Solo los permisos que cambian (lo que se envía a set_link_permissions). */
export function permissionChanges(before: Permissions, after: Permissions): Partial<Permissions> {
  const out: Partial<Permissions> = {};
  for (const k of PERMISSION_KEYS) if (before[k] !== after[k]) out[k] = after[k];
  return out;
}

/** Resumen corto de lo que se comparte: "Cuerpo, Nutrición" o "No compartes nada". */
export function permissionsSummary(p: Permissions): string {
  const on = PERMISSION_KEYS.filter((k) => p[k]).map((k) => SHORT_LABELS[k]);
  return on.length ? on.join(" · ") : "Aún no compartes nada";
}

const SHORT_LABELS: Record<PermissionKey, string> = {
  share_training: "Entrenamiento",
  share_nutrition: "Nutrición",
  share_body: "Cuerpo",
  share_activity: "Actividades",
  can_assign_training: "Asigna rutinas",
  can_assign_nutrition: "Fija objetivos y plan",
};

/** Texto de una fila de consent_events. */
export function consentEventLabel(permission: string, granted: boolean): string {
  if (permission === "all") return "Vínculo terminado: se retiraron todos los permisos";
  const label = permission in SHORT_LABELS ? SHORT_LABELS[permission as PermissionKey] : permission;
  return `${label}: ${granted ? "activado" : "retirado"}`;
}

/** Bloques de access_logs.scope. */
export function accessScopeLabel(scope: string): string {
  switch (scope) {
    case "training":
      return "Entrenamiento";
    case "nutrition":
      return "Nutrición";
    case "body":
      return "Cuerpo";
    case "activity":
      return "Actividades";
    default:
      return scope;
  }
}

// ─────────────────────────────────────────────
// Invitaciones
// ─────────────────────────────────────────────

export type InvitationStatus = "pending" | "used" | "expired";

export function invitationStatus(
  inv: { used_at: string | null; expires_at: string },
  now: Date = new Date(),
): InvitationStatus {
  if (inv.used_at) return "used";
  return new Date(inv.expires_at).getTime() < now.getTime() ? "expired" : "pending";
}

/** Normaliza lo que escribe el cliente: sin espacios ni guiones y en mayúsculas. */
export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

/** Los códigos son 8 caracteres hexadecimales (create_invitation). */
export function isInviteCode(code: string): boolean {
  return /^[0-9A-F]{8}$/.test(code);
}

/** "AB12 CD34": más fácil de leer y dictar. */
export function formatInviteCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

/** Mensaje para compartir el código por WhatsApp o email. */
export function invitationMessage(proName: string, code: string, appUrl: string): string {
  return (
    `${proName} te invita a hacer seguimiento en Pulso.\n` +
    `1. Entra en ${appUrl} (o regístrate).\n` +
    `2. Ve a Ajustes › Mis profesionales y escribe este código: ${code}\n` +
    `Caduca en ${INVITATION_DAYS} días. Tú decides qué compartes.`
  );
}

// ─────────────────────────────────────────────
// Errores de las RPC → español
// ─────────────────────────────────────────────

const RPC_ERRORS: Record<string, string> = {
  invalid_code: "Ese código no es válido, ya se ha usado o ha caducado. Pide uno nuevo a tu profesional.",
  self_link: "Ese código es tuyo: no puedes vincularte contigo.",
  already_linked: "Ya estás vinculado con este profesional. Puedes cambiar sus permisos en Mis profesionales.",
  link_not_found: "Este vínculo ya no está activo.",
  not_a_professional: "Primero activa el modo profesional en Ajustes.",
  mfa_required: "Por seguridad, verifica tu código de la app de autenticación.",
  not_authenticated: "Tu sesión ha caducado. Vuelve a entrar.",
};

/** Traduce el error de una RPC (raise exception 'codigo') a un mensaje para el usuario. */
export function rpcErrorMessage(error: { message?: string } | null | undefined, fallback: string): string {
  const code = error?.message?.trim();
  return (code && RPC_ERRORS[code]) || fallback;
}
