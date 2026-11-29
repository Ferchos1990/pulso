import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getNutritionContext, getRangeData, planTargets } from "@/app/(cliente)/comida/data";
import { getBodyEntries } from "@/app/(cliente)/cuerpo/data";
import { getActivitiesLite, getWorkoutsLite } from "@/app/(cliente)/hoy/data";
import { dailyWeights, latestWeight, movingAverage7, sortEntries } from "@/lib/logic/body";
import { addDays } from "@/lib/logic/dates";
import { periodSummary } from "@/lib/logic/nutrition";
import { lastPeriods } from "@/lib/logic/periods";
import { periodActivityStats } from "@/lib/logic/reports";
import { exerciseKcalByPeriod } from "@/lib/logic/section-reports";
import type { WeekRow } from "@/lib/logic/weekly-summary";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

/** Qué bloques se pueden leer (el cliente, todos; el profesional, los que le comparten). */
export type WeeklyShares = { training: boolean; nutrition: boolean; body: boolean; activity: boolean };

export const ALL_SHARES: WeeklyShares = { training: true, nutrition: true, body: true, activity: true };

export const WEEKS = 8;

export type WeeklyReport = {
  rows: WeekRow[];
  adherenceTarget: number;
  kcalGoal: number | null;
  shares: WeeklyShares;
};

/**
 * Datos del resumen semanal: las `WEEKS` semanas completas anteriores a la actual (la última es
 * «la semana pasada»). Solo se leen los bloques de `shares`; el resto queda a null.
 */
export async function getWeeklyReport(supabase: DB, userId: string, today: string, shares: WeeklyShares = ALL_SHARES): Promise<WeeklyReport> {
  const periods = lastPeriods("week", WEEKS + 1, today).slice(0, WEEKS);
  const from = periods[0]!.from;
  const to = periods[periods.length - 1]!.to;
  const none = Promise.resolve(null);

  const [ctx, food, body, workouts, activities] = await Promise.all([
    shares.nutrition ? getNutritionContext(supabase, userId) : none,
    shares.nutrition ? getRangeData(supabase, userId, from, to) : none,
    shares.body ? getBodyEntries(supabase, userId) : none,
    shares.training ? getWorkoutsLite(supabase, userId, from, to) : none,
    shares.activity ? getActivitiesLite(supabase, userId, from, to) : none,
  ]);

  const plan = ctx ? planTargets(ctx.plan) : null;
  const daily = body ? dailyWeights(body) : [];
  const weightKg = body ? latestWeight(body) : null;
  const st = periodActivityStats(periods, workouts ?? [], activities ?? []);
  const burn = exerciseKcalByPeriod(periods, workouts ?? [], activities ?? [], weightKg);
  const sorted = body ? sortEntries(body) : [];

  const rows: WeekRow[] = periods.map((p, i) => {
    const nut = ctx && food ? periodSummary({ from: p.from, to: p.to, today, data: food, goals: ctx.goals, plan, freePerWeek: ctx.freePerWeek }) : null;
    const waists = sorted.filter((e) => e.date >= p.from && e.date < p.to && e.waist != null);
    const sunday = addDays(p.to, -1);
    // Peso de la semana = media de 7 días el domingo, solo si se pesó esa semana.
    const weighed = daily.some((d) => d.date >= p.from && d.date < p.to);
    const s = st[i]!;
    const hasExercise = shares.training || shares.activity;
    return {
      from: p.from,
      label: p.label,
      title: p.title,
      workouts: shares.training ? s.gym : null,
      activities: shares.activity ? s.other : null,
      minutes: (shares.training ? s.gymMinutes : 0) + (shares.activity ? s.otherMinutes : 0),
      adherence: nut?.meals.pct ?? null,
      mealsDone: nut?.meals.done ?? 0,
      mealsTotal: nut?.meals.total ?? 0,
      kcalIn: nut?.avg?.kcal ?? null,
      kcalOut: hasExercise ? Math.round(burn[i]!.total / 7) : null,
      weight: weighed ? movingAverage7(daily, sunday) : null,
      waist: waists.length ? waists[waists.length - 1]!.waist : null,
    };
  });

  return {
    rows,
    adherenceTarget: ctx?.adherenceTarget ?? 80,
    kcalGoal: ctx?.goals.kcal ?? null,
    shares,
  };
}
