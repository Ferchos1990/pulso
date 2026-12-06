"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { checkGoals, goalBaseline, GOAL_SELECT, toGoal } from "@/lib/goals-server";
import { madridToday } from "@/lib/logic/dates";
import { freeSteps, type GoalKind } from "@/lib/logic/goals";
import { sendPushToUser, pushConfigured } from "@/lib/push";
import {
  copyGoalsSchema,
  firstError,
  freeGoalStateSchema,
  goalInputSchema,
  goalRow,
  MAX_GOALS_PER_YEAR,
  pushSubscriptionSchema,
  updateFreeGoalSchema,
  updateGoalSchema,
} from "@/lib/validation/goals";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GENERIC = "No hemos podido guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";
const PAST = "Las metas de años pasados están archivadas: no se pueden cambiar.";

function done<T extends object>(extra?: T): ActionResult<T> {
  revalidatePath("/", "layout");
  return { ok: true, ...(extra as T) };
}

const thisYear = () => Number(madridToday().slice(0, 4));

/** Crea una meta del año actual o del siguiente. */
export async function createGoal(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = goalInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const g = parsed.data;
  if (g.year < thisYear()) return { ok: false, error: PAST };
  if (g.year > thisYear() + 1) return { ok: false, error: "Solo puedes crear metas de este año o del siguiente." };
  const { supabase, userId } = await requireUser();
  const { count } = await supabase.from("goals").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("year", g.year);
  if ((count ?? 0) >= MAX_GOALS_PER_YEAR) return { ok: false, error: `Como mucho ${MAX_GOALS_PER_YEAR} metas por año.` };
  const draft = goalRow(g);
  const baseline = await goalBaseline(supabase, userId, {
    kind: g.kind,
    exerciseId: draft.exercise_id,
    exerciseName: draft.exercise_name,
    method: draft.method,
    measure: draft.measure,
  });
  let row = draft;
  if (g.kind === "body") {
    // «Bajar 2 kg»: el objetivo se calcula con el valor actual (peso: media de 7 días).
    let t = g.target;
    if (g.change != null) {
      if (baseline == null) {
        return {
          ok: false,
          error:
            g.measure === "weight"
              ? "Aún no tienes ningún peso registrado: registra tu peso en Cuerpo o escribe el peso al que quieres llegar."
              : "Aún no tienes esta medida registrada: regístrala en Cuerpo o escribe el valor al que quieres llegar.",
        };
      }
      t = Math.round((baseline + g.change) * 10) / 10;
    }
    if (t == null || !(t > 0) || t > 1000) return { ok: false, error: "El objetivo no es válido. Revisa el número." };
    row = goalRow(g, t);
  }
  const { data, error } = await supabase.from("goals").insert({ ...row, baseline, user_id: userId }).select("id").single();
  if (error || !data) return { ok: false, error: GENERIC };
  // Si ya está cumplida con lo registrado (p. ej. una marca de fuerza), se celebra al momento.
  await checkGoals(supabase, userId, [g.kind]);
  return done({ id: data.id });
}

/** Ejemplos que se crean con un toque desde la pantalla vacía de Metas. */
const EXAMPLE_GOALS = {
  lose2kg: { kind: "body", target: null, change: -2, measure: "weight" },
  run100: { kind: "distance", period: "year", target: 100, sport: "run" },
  train3: { kind: "frequency", period: "week", target: 3, scope: "all", sport: null },
} as const;

const exampleSchema = z.object({
  example: z.enum(["lose2kg", "run100", "train3"], { error: "Ejemplo no válido." }),
  year: z.number().int().min(2020).max(2100),
});

/**
 * Crea una meta de ejemplo («Bajar 2 kg», «Correr 100 km este año», «Entrenar 3 veces por
 * semana») con la misma validación y lógica que «Nueva meta». «Bajar 2 kg» necesita un peso
 * registrado: si no lo hay, devuelve el mismo error que el formulario.
 */
export async function createExampleGoal(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = exampleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  return createGoal({ ...EXAMPLE_GOALS[parsed.data.example], year: parsed.data.year });
}

/** Cambia el valor objetivo (solo metas de este año o del siguiente). */
export async function updateGoalTarget(input: unknown): Promise<ActionResult> {
  const parsed = updateGoalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, userId } = await requireUser();
  const { data: g } = await supabase.from("goals").select("year, kind").eq("id", parsed.data.id).eq("user_id", userId).maybeSingle();
  if (!g) return { ok: false, error: "No encontramos esa meta." };
  if (g.year < thisYear()) return { ok: false, error: PAST };
  if (g.kind === "free") return { ok: false, error: "Las metas libres se cambian desde su propia ficha." };
  if (g.kind === "nutrition" && parsed.data.target > 100) return { ok: false, error: "El porcentaje no puede pasar de 100." };
  const { error } = await supabase
    .from("goals")
    .update({ target: parsed.data.target, achieved_at: null })
    .eq("id", parsed.data.id)
    .eq("user_id", userId);
  if (error) return { ok: false, error: GENERIC };
  await checkGoals(supabase, userId, [g.kind as GoalKind]);
  return done();
}

/** Borra una meta (y sus celebraciones). Las de años pasados se conservan en el archivo. */
export async function deleteGoal(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Meta no válida." };
  const { supabase, userId } = await requireUser();
  const { data: g } = await supabase.from("goals").select("year").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!g) return { ok: false, error: "No encontramos esa meta." };
  if (g.year < thisYear()) return { ok: false, error: PAST };
  const { error } = await supabase.from("goals").delete().eq("id", id).eq("user_id", userId);
  if (error) return { ok: false, error: GENERIC };
  return done();
}

/** Revisión anual: copia las metas elegidas de un año al siguiente con los valores ajustados. */
export async function copyGoals(input: unknown): Promise<ActionResult<{ count: number; year: number }>> {
  const parsed = copyGoalsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { fromYear, items } = parsed.data;
  const toYear = fromYear + 1;
  if (toYear < thisYear() || toYear > thisYear() + 1) return { ok: false, error: "Solo se pueden copiar al año actual o al siguiente." };
  const { supabase, userId } = await requireUser();
  const { data: rows } = await supabase
    .from("goals")
    .select(GOAL_SELECT)
    .eq("user_id", userId)
    .eq("year", fromYear)
    .in(
      "id",
      items.map((i) => i.id),
    );
  const source = (rows ?? []).map(toGoal);
  if (!source.length) return { ok: false, error: "No encontramos esas metas." };
  const { count } = await supabase.from("goals").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("year", toYear);
  if ((count ?? 0) + source.length > MAX_GOALS_PER_YEAR) return { ok: false, error: `Como mucho ${MAX_GOALS_PER_YEAR} metas por año.` };

  const inserts = await Promise.all(
    source.map(async (g) => {
      const t = items.find((i) => i.id === g.id)!.target;
      return {
        user_id: userId,
        year: toYear,
        kind: g.kind,
        period: g.period,
        target: g.kind === "nutrition" ? Math.min(100, t) : g.kind === "free" ? g.target : t,
        scope: g.scope,
        sport: g.sport,
        exercise_id: g.exerciseId,
        exercise_name: g.exerciseName,
        method: g.method,
        measure: g.measure,
        baseline: await goalBaseline(supabase, userId, g),
        copied_from: g.id,
        title: g.kind === "free" ? g.title : null,
        // Fecha límite: el mismo día del año siguiente (el 29 de febrero pasa al 28).
        deadline: g.kind === "free" && g.deadline ? nextYearDay(g.deadline) : null,
      };
    }),
  );
  const { error } = await supabase.from("goals").insert(inserts);
  if (error) return { ok: false, error: GENERIC };
  return done({ count: inserts.length, year: toYear });
}

function nextYearDay(day: string): string {
  const y = Number(day.slice(0, 4)) + 1;
  const md = day.slice(5);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return `${y}-${md === "02-29" && !leap ? "02-28" : md}`;
}

// ─────────────────────────────────────────────
// Metas libres
// ─────────────────────────────────────────────

async function ownFreeGoal(id: string) {
  const ctx = await requireUser();
  const { data: g } = await ctx.supabase
    .from("goals")
    .select("year, kind, target, steps_done, achieved_at")
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .maybeSingle();
  return { ...ctx, g };
}

/** Cambia el texto, la fecha límite o los pasos de una meta libre. */
export async function updateFreeGoal(input: unknown): Promise<ActionResult> {
  const parsed = updateFreeGoalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { id, title, deadline, steps } = parsed.data;
  const { supabase, userId, g } = await ownFreeGoal(id);
  if (!g || g.kind !== "free") return { ok: false, error: "No encontramos esa meta." };
  if (g.year < thisYear()) return { ok: false, error: PAST };
  if (deadline && deadline.slice(0, 4) !== String(g.year)) {
    return { ok: false, error: "La fecha límite tiene que ser del mismo año que la meta." };
  }
  const target = Math.max(1, steps);
  const { error } = await supabase
    .from("goals")
    .update({ title, deadline, target, steps_done: Math.min(g.steps_done, steps) })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return { ok: false, error: GENERIC };
  return done();
}

/**
 * Avanza los pasos o marca/desmarca como cumplida una meta libre. Al completar todos los pasos
 * se marca sola como cumplida. Al cumplirla se apunta la celebración (una sola vez).
 */
export async function setFreeGoalState(input: unknown): Promise<ActionResult> {
  const parsed = freeGoalStateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { id, stepsDone, done: markDone } = parsed.data;
  const { supabase, userId, g } = await ownFreeGoal(id);
  if (!g || g.kind !== "free") return { ok: false, error: "No encontramos esa meta." };
  if (g.year < thisYear()) return { ok: false, error: PAST };
  const steps = freeSteps({ kind: "free", target: Number(g.target) });
  const nextSteps = steps ? Math.min(steps, stepsDone ?? g.steps_done) : 0;
  // Completar el último paso la marca como cumplida; desmarcar a mano (sin pasos) la deja sin cumplir.
  const isDone = markDone || (stepsDone != null && steps > 0 && nextSteps >= steps);
  const { error } = await supabase
    .from("goals")
    .update({
      steps_done: nextSteps,
      achieved_at: isDone ? (g.achieved_at ?? new Date().toISOString()) : null,
    })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return { ok: false, error: GENERIC };
  if (isDone && !g.achieved_at) {
    await supabase
      .from("goal_events")
      .upsert({ goal_id: id, user_id: userId, period_key: `Y:${g.year}` }, { onConflict: "goal_id,period_key", ignoreDuplicates: true });
  }
  return done();
}

// ─────────────────────────────────────────────
// Notificaciones push
// ─────────────────────────────────────────────

/** Guarda la suscripción de este dispositivo y activa los avisos de metas. */
export async function enableGoalPush(input: unknown): Promise<ActionResult> {
  if (!pushConfigured()) return { ok: false, error: "Las notificaciones aún no están configuradas en el servidor." };
  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "El navegador no ha dado una suscripción válida. Inténtalo de nuevo." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
  });
  if (error) return { ok: false, error: GENERIC };
  const { error: e2 } = await supabase.from("user_settings").upsert({ user_id: userId, goal_push: true }, { onConflict: "user_id" });
  if (e2) return { ok: false, error: GENERIC };
  return done();
}

/** Desactiva los avisos: borra la suscripción de este dispositivo y apaga el interruptor. */
export async function disableGoalPush(endpoint: string | null): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  if (endpoint && z.url().safeParse(endpoint).success) {
    await supabase.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
  }
  const { count } = await supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", userId);
  // Si no queda ningún dispositivo, el interruptor se apaga del todo.
  if (!count) {
    const { error } = await supabase.from("user_settings").upsert({ user_id: userId, goal_push: false }, { onConflict: "user_id" });
    if (error) return { ok: false, error: GENERIC };
  }
  return done();
}

/** Envía una notificación de prueba a los dispositivos del usuario. */
export async function sendTestPush(): Promise<ActionResult<{ sent: number }>> {
  const { supabase, userId } = await requireUser();
  const sent = await sendPushToUser(supabase, userId, {
    title: "Pulso",
    body: "Notificaciones activadas: te avisaremos cuando cumplas una meta.",
    url: "/metas",
    tag: "pulso-prueba",
  });
  if (!sent) return { ok: false, error: "No se ha podido enviar. Comprueba que las notificaciones están permitidas para Pulso." };
  return { ok: true, sent };
}
