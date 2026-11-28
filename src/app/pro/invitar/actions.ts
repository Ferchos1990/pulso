"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { rpcErrorMessage } from "@/lib/logic/linking";
import { inviteNoteSchema, uuidSchema } from "@/lib/validation/linking";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** Nuevo código (create_invitation: exige ser profesional y sesión aal2 en la base de datos). */
export async function createInvitation(note: unknown): Promise<Result<{ code: string }>> {
  const parsed = inviteNoteSchema.safeParse(typeof note === "string" ? note : "");
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Nota no válida." };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("create_invitation", parsed.data ? { p_note: parsed.data } : {});
  if (error || !data) {
    return { ok: false, error: rpcErrorMessage(error, "No hemos podido generar el código. Inténtalo de nuevo.") };
  }
  revalidatePath("/pro/invitar");
  return { ok: true, data: { code: data } };
}

/** Borra una invitación propia (RLS: invitations_delete solo deja borrar las del profesional). */
export async function deleteInvitation(id: unknown): Promise<Result> {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "Datos no válidos. Recarga la página." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("invitations").delete().eq("id", parsed.data).eq("pro_id", userId);
  if (error) return { ok: false, error: "No hemos podido borrar la invitación. Inténtalo de nuevo." };
  revalidatePath("/pro/invitar");
  return { ok: true, data: undefined };
}
