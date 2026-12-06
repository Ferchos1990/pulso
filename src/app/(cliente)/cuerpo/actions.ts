"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { checkGoals } from "@/lib/goals-server";
import { madridToday } from "@/lib/logic/dates";
import { bodyEntrySchema, bodyRow, checkinSchema, firstError } from "@/lib/validation/body";

export type ActionResult = { ok: true } | { ok: false; error: string };

const GENERIC = "No hemos podido guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";

function done(): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Crea o edita un registro de peso y medidas. La suma de pliegues se calcula aquí. */
export async function saveBodyEntry(input: unknown): Promise<ActionResult> {
  const parsed = bodyEntrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const e = parsed.data;
  if (e.date > madridToday()) return { ok: false, error: "La fecha no puede ser futura." };

  const row = bodyRow(e);

  const { supabase, userId } = await requireUser();
  if (e.id) {
    const { data, error } = await supabase
      .from("body_measurements")
      .update(row)
      .eq("id", e.id)
      .eq("user_id", userId)
      .select("id");
    if (error || !data?.length) return { ok: false, error: GENERIC };
  } else {
    const { error } = await supabase.from("body_measurements").insert({ ...row, user_id: userId, created_by: userId });
    if (error) return { ok: false, error: GENERIC };
  }
  await checkGoals(supabase, userId, ["body"]);
  return done();
}

export async function deleteBodyEntry(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Registro no válido." };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("body_measurements")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "No hemos podido borrar el registro." };
  return done();
}

/** Frecuencia del recordatorio de peso o de medidas. */
export async function setCheckin(input: unknown): Promise<ActionResult> {
  const parsed = checkinSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const patch = parsed.data.which === "weight" ? { checkin_weight: parsed.data.freq } : { checkin_measures: parsed.data.freq };
  const { error } = await supabase.from("user_settings").update(patch).eq("user_id", userId);
  if (error) return { ok: false, error: GENERIC };
  return done();
}
