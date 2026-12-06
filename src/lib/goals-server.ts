import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getNutritionContext, getRangeData, planTargets } from "@/app/(cliente)/comida/data";
import { getBodyEntries } from "@/app/(cliente)/cuerpo/data";
import { isSportId } from "@/lib/logic/activity";
import { addDays, madridToday, madridToIso, startOfMonthKey, startOfWeekKey } from "@/lib/logic/dates";
import {
  bodyCurrent,
  celebratableKeys,
  goalProgress,
  goalSeries,
  GOAL_KINDS,
  yearDataEnd,
  type BodyMeasure,
  type FrequencyScope,
  type Goal,
  type GoalData,
  type GoalKind,
  type GoalPeriod,
  type GoalProgress,
  type GoalSeries,
  type StrengthMethod,
} from "@/lib/logic/goals";
import { dayOf } from "@/lib/logic/periods";
import { estimatedOneRepMax } from "@/lib/logic/training";
import { sendPushToUser } from "@/lib/push";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;
type GoalRow = Database["public"]["Tables"]["goals"]["Row"];

export const GOAL_SELECT =
  "id, user_id, year, kind, block, period, target, scope, sport, exercise_id, exercise_name, method, measure, baseline, achieved_at, copied_from, created_at, updated_at, title, deadline, steps_done";

export function toGoal(r: GoalRow): Goal {
  return {
    id: r.id,
    year: r.year,
    kind: (GOAL_KINDS as readonly string[]).includes(r.kind) ? (r.kind as GoalKind) : "frequency",
    period: r.period as GoalPeriod,
    target: Number(r.target),
    scope: (r.scope as FrequencyScope | null) ?? null,
    sport: isSportId(r.sport) ? r.sport : null,
    exerciseId: r.exercise_id,
    exerciseName: r.exercise_name,
    method: (r.method as StrengthMethod | null) ?? null,
    measure: (r.measure as BodyMeasure | null) ?? null,
    baseline: r.baseline == null ? null : Number(r.baseline),
    achievedAt: r.achieved_at,
    createdAt: r.created_at,
    title: r.title,
    deadline: r.deadline,
    stepsDone: r.steps_done,
  };
}

const ORDER: Record<GoalKind, number> = { body: 0, distance: 1, strength: 2, frequency: 3, nutrition: 4, free: 5 };

/** Metas de un año (con la sesión del usuario o del profesional: RLS filtra por bloque). */
export async function getGoals(supabase: DB, userId: string, year: number): Promise<Goal[]> {
  const { data } = await supabase.from("goals").select(GOAL_SELECT).eq("user_id", userId).eq("year", year).order("created_at");
  return (data ?? []).map(toGoal).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/** Años con metas (para el archivo), del más reciente al más antiguo. */
export async function getGoalYears(supabase: DB, userId: string): Promise<number[]> {
  const { data } = await supabase.from("goals").select("year").eq("user_id", userId).order("year", { ascending: false }).limit(500);
  return [...new Set((data ?? []).map((r) => r.year))];
}

const PAGE = 1000;
const startIso = (day: string) => madridToIso(day, "00:00")!;

/**
 * Lee solo los datos que necesitan esas metas, en [from, to). `nutritionFrom` permite leer menos
 * comidas (al comprobar metas tras guardar basta con el periodo anterior y el actual).
 */
export async function loadGoalData(
  supabase: DB,
  userId: string,
  goals: Goal[],
  from: string,
  to: string,
  nutritionFrom: string = from,
): Promise<GoalData> {
  const needWorkouts = goals.some((g) => g.kind === "frequency" && g.scope !== "sport");
  const needActivities = goals.some((g) => (g.kind === "frequency" && g.scope !== "gym") || g.kind === "distance");
  const strength = goals.filter((g) => g.kind === "strength");
  const needBody = goals.some((g) => g.kind === "body");
  const needNutrition = goals.some((g) => g.kind === "nutrition");

  const workouts = async () => {
    const out: GoalData["workouts"] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data } = await supabase
        .from("workouts")
        .select("started_at")
        .eq("user_id", userId)
        .gte("started_at", startIso(from))
        .lt("started_at", startIso(to))
        .order("started_at")
        .range(offset, offset + PAGE - 1);
      for (const w of data ?? []) out.push({ startedDay: dayOf(w.started_at) });
      if (!data || data.length < PAGE) break;
    }
    return out;
  };
  const activities = async () => {
    const out: GoalData["activities"] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data } = await supabase
        .from("activities")
        .select("sport, started_at, distance_m")
        .eq("user_id", userId)
        .gte("started_at", startIso(from))
        .lt("started_at", startIso(to))
        .order("started_at")
        .range(offset, offset + PAGE - 1);
      for (const a of data ?? []) out.push({ sport: a.sport, startedDay: dayOf(a.started_at), distanceM: a.distance_m });
      if (!data || data.length < PAGE) break;
    }
    return out;
  };
  const sets = async () => {
    const out: GoalData["sets"] = [];
    await Promise.all(
      strength.map(async (g) => {
        let q = supabase
          .from("workout_sets")
          .select("exercise_id, exercise_name, kg, reps, workouts!inner(user_id, started_at)")
          .eq("workouts.user_id", userId)
          .gte("workouts.started_at", startIso(from))
          .lt("workouts.started_at", startIso(to))
          .gt("kg", 0)
          .limit(PAGE);
        q = g.exerciseId ? q.eq("exercise_id", g.exerciseId) : q.eq("exercise_name", g.exerciseName ?? "");
        const { data } = await q;
        for (const s of data ?? []) {
          out.push({
            exerciseId: s.exercise_id,
            exerciseName: s.exercise_name,
            kg: Number(s.kg),
            reps: s.reps,
            day: dayOf(s.workouts.started_at),
          });
        }
      }),
    );
    return out;
  };
  const nutrition = async (): Promise<GoalData["nutrition"]> => {
    const [ctx, data] = await Promise.all([getNutritionContext(supabase, userId), getRangeData(supabase, userId, nutritionFrom, to)]);
    return { data, goals: ctx.goals, plan: planTargets(ctx.plan), adherenceTarget: ctx.adherenceTarget };
  };

  const [w, a, s, b, nu] = await Promise.all([
    needWorkouts ? workouts() : [],
    needActivities ? activities() : [],
    strength.length ? sets() : [],
    needBody ? getBodyEntries(supabase, userId) : [],
    needNutrition ? nutrition() : null,
  ]);
  return { workouts: w, activities: a, sets: s, body: b, nutrition: nu };
}

export type GoalWithProgress = {
  goal: Goal;
  progress: GoalProgress;
  /** Evolución para el gráfico del detalle (solo si se pide con `series: true`). */
  series?: GoalSeries | null;
};

/**
 * Metas de un año con su progreso calculado. Con `series: true` añade la evolución de cada meta
 * (pantalla de Metas) con los mismos datos leídos, sin consultas extra.
 */
export async function getGoalsWithProgress(
  supabase: DB,
  userId: string,
  year: number,
  today = madridToday(),
  opts: { series?: boolean } = {},
): Promise<GoalWithProgress[]> {
  const goals = await getGoals(supabase, userId, year);
  if (!goals.length) return [];
  const end = yearDataEnd(year);
  const tomorrow = addDays(today, 1);
  const data = await loadGoalData(supabase, userId, goals, `${year}-01-01`, end < tomorrow ? end : tomorrow);
  return goals.map((goal) => ({
    goal,
    progress: goalProgress(goal, data, today),
    ...(opts.series ? { series: goalSeries(goal, data, today) } : {}),
  }));
}

/** Valor de partida al crear una meta de fuerza o de cuerpo (para la barra y el ritmo). */
export async function goalBaseline(
  supabase: DB,
  userId: string,
  g: { kind: GoalKind; exerciseId: string | null; exerciseName: string | null; method: StrengthMethod | null; measure: BodyMeasure | null },
): Promise<number | null> {
  if (g.kind === "body" && g.measure) {
    return bodyCurrent(g.measure, await getBodyEntries(supabase, userId), madridToday());
  }
  if (g.kind === "strength") {
    let q = supabase
      .from("workout_sets")
      .select("kg, reps, workouts!inner(user_id)")
      .eq("workouts.user_id", userId)
      .gt("kg", 0)
      .gt("reps", 0)
      .limit(PAGE);
    q = g.exerciseId ? q.eq("exercise_id", g.exerciseId) : q.eq("exercise_name", g.exerciseName ?? "");
    const { data } = await q;
    let best: number | null = null;
    for (const s of data ?? []) {
      const v = g.method === "e1rm" ? estimatedOneRepMax(Number(s.kg), s.reps) : Number(s.kg);
      if (best == null || v > best) best = v;
    }
    return best == null ? null : Math.round(best * 10) / 10;
  }
  return null;
}

/**
 * Tras guardar un registro: comprueba las metas de esos tipos del año actual, apunta las que se
 * acaban de cumplir (goal_events, una sola vez por periodo) y, si el usuario lo ha activado,
 * envía la notificación push. Nunca lanza: un fallo aquí no puede estropear el guardado.
 */
export async function checkGoals(supabase: DB, userId: string, kinds: readonly GoalKind[]): Promise<void> {
  try {
    const today = madridToday();
    const year = Number(today.slice(0, 4));
    const { data: rows } = await supabase
      .from("goals")
      .select(GOAL_SELECT)
      .eq("user_id", userId)
      .eq("year", year)
      .in("kind", [...kinds]);
    const goals = (rows ?? []).map(toGoal).filter((g) => g.period !== "year" || !g.achievedAt);
    if (!goals.length) return;

    const tomorrow = addDays(today, 1);
    const end = yearDataEnd(year);
    // Nutrición: basta con el periodo anterior y el actual.
    const nutritionFrom = goals.some((g) => g.kind === "nutrition" && g.period === "month")
      ? startOfMonthKey(today, -1)
      : addDays(startOfWeekKey(today), -7);
    const data = await loadGoalData(supabase, userId, goals, `${year}-01-01`, end < tomorrow ? end : tomorrow, nutritionFrom);

    const events = goals.flatMap((g) =>
      celebratableKeys(g, goalProgress(g, data, today), today).map((period_key) => ({ goal_id: g.id, user_id: userId, period_key })),
    );
    if (!events.length) return;
    const { data: created } = await supabase
      .from("goal_events")
      .upsert(events, { onConflict: "goal_id,period_key", ignoreDuplicates: true })
      .select("goal_id, period_key");
    const yearDone = events.filter((e) => e.period_key.startsWith("Y:")).map((e) => e.goal_id);
    if (yearDone.length) {
      await supabase.from("goals").update({ achieved_at: new Date().toISOString() }).in("id", yearDone).is("achieved_at", null);
    }
    if (!created?.length) return;

    const { data: settings } = await supabase.from("user_settings").select("goal_push").eq("user_id", userId).maybeSingle();
    if (!settings?.goal_push) return;
    const only = created.length === 1 ? created[0]!.period_key : null;
    await sendPushToUser(supabase, userId, {
      title: "¡Meta cumplida! 🎉",
      // Texto genérico: sin valores de salud en la pantalla de bloqueo.
      body: only?.startsWith("W:")
        ? "Has cumplido tu meta de esta semana."
        : only?.startsWith("M:")
          ? "Has cumplido tu meta de este mes."
          : only
            ? `Has cumplido una de tus metas de ${year}.`
            : `Has cumplido ${created.length} metas.`,
      url: "/metas",
      tag: "pulso-metas",
    });
  } catch {
    // Las metas son un extra: el registro ya está guardado.
  }
}
