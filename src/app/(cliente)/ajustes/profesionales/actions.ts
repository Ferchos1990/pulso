"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { rpcErrorMessage } from "@/lib/logic/linking";
import { inviteCodeSchema, permissionsSchema, uuidSchema } from "@/lib/validation/linking";
import { commentSchema } from "@/lib/validation/pro";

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

// ─────────────────────────────────────────────
// Comentarios con un profesional
// ─────────────────────────────────────────────

type CommentResult = { ok: true } | { ok: false; error: string };

/** El cliente escribe en su conversación con un profesional (RLS: solo con vínculo activo). */
export async function sendCommentToPro(proId: string, input: unknown): Promise<CommentResult> {
  const id = uuidSchema.safeParse(proId);
  const parsed = commentSchema.safeParse(input);
  if (!id.success) return { ok: false, error: "Profesional no válido." };
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Escribe el comentario." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("comments").insert({
    client_id: userId,
    author_id: userId,
    pro_id: id.data,
    target_type: "general",
    body: parsed.data.body,
  });
  if (error) return { ok: false, error: "No hemos podido enviar el comentario. Comprueba que el vínculo sigue activo." };
  revalidatePath("/ajustes");
  return { ok: true };
}

/** Borra un comentario propio. */
export async function deleteMyComment(commentId: string): Promise<CommentResult> {
  const id = uuidSchema.safeParse(commentId);
  if (!id.success) return { ok: false, error: "Comentario no válido." };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase.from("comments").delete().eq("id", id.data).eq("author_id", userId).select("id");
  if (error || !data?.length) return { ok: false, error: "No hemos podido borrar el comentario." };
  revalidatePath("/ajustes");
  return { ok: true };
}
