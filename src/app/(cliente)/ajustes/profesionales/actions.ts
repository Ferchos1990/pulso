"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { rpcErrorMessage } from "@/lib/logic/linking";
import { inviteCodeSchema, permissionsSchema, uuidSchema } from "@/lib/validation/linking";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** El cliente canjea el código: nace un vínculo activo SIN permisos (accept_invitation). */
export async function acceptInvitation(rawCode: unknown): Promise<Result<{ linkId: string }>> {
  const parsed = inviteCodeSchema.safeParse(rawCode);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Código no válido." };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("accept_invitation", { p_code: parsed.data });
  if (error || !data) {
    return { ok: false, error: rpcErrorMessage(error, "No hemos podido usar el código. Inténtalo de nuevo.") };
  }
  revalidatePath("/ajustes");
  return { ok: true, data: { linkId: data } };
}

/** Solo el cliente cambia permisos; cada cambio queda en consent_events (set_link_permissions). */
export async function saveLinkPermissions(linkId: unknown, perms: unknown): Promise<Result> {
  const id = uuidSchema.safeParse(linkId);
  const p = permissionsSchema.safeParse(perms);
  if (!id.success || !p.success) return { ok: false, error: "Datos no válidos. Recarga la página." };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_link_permissions", { p_link: id.data, p_perms: p.data });
  if (error) return { ok: false, error: rpcErrorMessage(error, "No hemos podido guardar los permisos. Inténtalo de nuevo.") };
  revalidatePath("/ajustes", "layout");
  return { ok: true, data: undefined };
}

/** Termina el vínculo (revoke_link): permisos a cero y el profesional pierde el acceso al momento. */
export async function endLink(linkId: unknown): Promise<Result> {
  const id = uuidSchema.safeParse(linkId);
  if (!id.success) return { ok: false, error: "Datos no válidos. Recarga la página." };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("revoke_link", { p_link: id.data });
  if (error) return { ok: false, error: rpcErrorMessage(error, "No hemos podido terminar el vínculo. Inténtalo de nuevo.") };
  revalidatePath("/ajustes", "layout");
  return { ok: true, data: undefined };
}
