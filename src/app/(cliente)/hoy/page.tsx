import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ProComments } from "./_components/pro-comments";
import { PageHeader } from "@/components/page-header";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { activityKcal, formatKm, sportOf, workoutKcal } from "@/lib/logic/activity";
import { checkinReminder, latestWeight } from "@/lib/logic/body";
import { addDays, formatDayShort, formatKeyLong, madridToday, startOfMonthKey, startOfWeekKey, weekdayIndex } from "@/lib/logic/dates";
import { getWeeklyReport } from "@/lib/weekly-report";
import { getGoalsWithProgress, getGoalYears } from "@/lib/goals-server";
import { GoalRowContent, goalRowClass } from "../metas/_components/goal-row";
import { closestGoals, goalsSummary, goalsSummaryText } from "@/lib/logic/goals";
import { WeeklySummaryCard } from "@/components/weekly-summary-card";
import { adjustedTarget, evaluateDay, periodSummary } from "@/lib/logic/nutrition";
import { dayOf } from "@/lib/logic/periods";
import { activeDays, parseMonthParam, rangeTotals } from "@/lib/logic/reports";
import { formatDuration, formatFixed } from "@/lib/logic/training";
import { getNutritionContext, getRangeData, planTargets } from "../comida/data";
import { getSlots } from "@/lib/meal-prep-server";
import { prepAdherence } from "@/lib/logic/meal-prep";
import { CheckinBanner } from "../cuerpo/_components/checkin-banner";
import { getBodyEntries, getCheckinSettings } from "../cuerpo/data";
import { MonthCalendar } from "./_components/calendar";
import { QuickActions } from "./_components/quick-actions";
import { getActivitiesLite, getWorkoutsLite } from "./data";
import { BlockSkeleton, ScreenSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Hoy" };

const h2 = "mt-7 mb-3 font-heading text-2xl font-bold";

export default function HoyPage({ searchParams }: PageProps<"/hoy">) {
  return (
    <Suspense
      fallback={
        <>
          <Header subtitle="Tu resumen del día." />
          <ScreenSkeleton />
        </>
      }
    >
      <Hoy searchParams={searchParams} />
    </Suspense>
  );
}

function Header({ subtitle }: { subtitle: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <PageHeader title="Hoy" subtitle={subtitle} />
      <Link
        href="/ajustes"
        aria-label="Ajustes"
        className="mt-2 grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </Link>
    </div>
  );
}

async function Hoy({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <HoyScreen sp={{ ...sp }} />;
}

/**
 * Pantalla completa (datos + render) en `"use cache: private"`: vive solo en la memoria del
 * navegador de este usuario (5 min), así la pestaña se precarga y volver a ella es inmediato.
 * Guardar cualquier cambio (server actions con revalidatePath) invalida esta caché.
 */
async function HoyScreen({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const today = madridToday();
  const weekStart = startOfWeekKey(today);
  const tomorrow = addDays(today, 1);
  const requested = parseMonthParam(sp.mes);
  const month = requested && requested <= today ? requested : startOfMonthKey(today);
  const monthEnd = startOfMonthKey(month, 1);
  // Un solo rango que cubre el mes del calendario y la semana actual.
  const from = month < weekStart ? month : weekStart;
  const to = monthEnd > tomorrow ? monthEnd : tomorrow;

  // Comidas desde el lunes o el día 1 (lo que sea antes): semana y objetivo ajustado (tanda 6).
  const thisMonth = startOfMonthKey(today);
  const foodFrom = thisMonth < weekStart ? thisMonth : weekStart;

  const { supabase, userId } = await requireSessionUser();
  const [profile, ctx, food, body, checkin, workouts, activities, lastW, lastA, prepSlots] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    getNutritionContext(supabase, userId),
    getRangeData(supabase, userId, foodFrom, tomorrow),
    getBodyEntries(supabase, userId),
    getCheckinSettings(supabase, userId),
    getWorkoutsLite(supabase, userId, from, to),
    getActivitiesLite(supabase, userId, from, to),
    getWorkoutsLite(supabase, userId, null, null, 4),
    getActivitiesLite(supabase, userId, null, null, 4),
    getSlots(supabase, userId, weekStart, addDays(weekStart, 7)),
  ]);

  const plan = planTargets(ctx.plan);
  const day = evaluateDay(food[today] ?? { entries: [], marks: {} }, ctx.goals, plan);
  const t = day.totals;
  const adjusted = adjustedTarget({ today, data: food, goals: ctx.goals, plan });
  const left = ctx.goals.kcal - t.kcal;
  const weight = latestWeight(body);
  const burned =
    activities.filter((a) => dayOf(a.startedAt) === today).reduce((s, a) => s + activityKcal(a.sport, a.durationSeconds, weight), 0) +
    workouts.filter((w) => dayOf(w.startedAt) === today).reduce((s, w) => s + workoutKcal(w.durationSeconds, weight), 0);
  const week = rangeTotals(workouts, activities, weekStart, addDays(weekStart, 7));
  const adh = periodSummary({ from: weekStart, to: addDays(weekStart, 7), today, data: food, goals: ctx.goals, plan }).meals;
  const prep = prepAdherence(prepSlots, today);
  const prepToday = prepSlots.filter((p) => p.day === today && p.status == null);
  const reminder = checkinReminder(body, checkin.weight, checkin.measures, today);
  const name = profile.data?.display_name?.trim();
  const recent = [
    ...lastW.map((w) => ({
      at: w.startedAt,
      href: `/entrenar/historial/${w.id}`,
      color: "var(--gym)",
      title: w.name,
      sub: `${formatDayShort(w.startedAt)} · ${formatDuration(w.durationSeconds)} · ${formatFixed(w.volume)} kg movidos`,
    })),
    ...lastA.map((a) => ({
      at: a.startedAt,
      href: `/actividad/${a.id}`,
      color: "var(--move)",
      title: sportOf(a.sport).name,
      sub: `${formatDayShort(a.startedAt)} · ${formatDuration(a.durationSeconds)}${a.distanceM ? ` · ${formatKm(a.distanceM)} km` : ""}`,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 4);

  const monday = weekdayIndex(today) === 0;
  const ring = 2 * Math.PI * 54;
  const frac = ctx.goals.kcal > 0 ? Math.min(1, t.kcal / ctx.goals.kcal) : 0;
  const good = adh.pct != null && adh.pct >= ctx.adherenceTarget;

  return (
    <>
      <Header subtitle={`${name ? `Hola, ${name} · ` : ""}${formatKeyLong(today).replace(/^./, (c) => c.toUpperCase())}`} />

      {reminder ? (
        <div className="mb-3">
          <CheckinBanner reminder={reminder} />
        </div>
      ) : null}

      <Suspense fallback={null}>
        <ProComments supabase={supabase} userId={userId} today={today} />
      </Suspense>

      {/* Los lunes, el resumen de la semana pasada va arriba; el resto de la semana, más abajo. */}
      {monday ? (
        <div className="mb-3">
          <Suspense fallback={<BlockSkeleton />}>
            <WeeklyLoader supabase={supabase} userId={userId} today={today} />
          </Suspense>
        </div>
      ) : null}

      <section aria-label="Calorías y macros de hoy" className="flex items-center gap-4 rounded-[18px] border border-line bg-surface p-4">
        <div className="relative size-32 shrink-0">
          <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r="54" fill="none" stroke="var(--surface2)" strokeWidth="11" />
            <circle
              cx="60"
              cy="60"
              r="54"
              fill="none"
              stroke={left >= 0 ? "var(--food)" : "var(--warn)"}
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray={ring}
              strokeDashoffset={ring * (1 - frac)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <b className="font-heading text-3xl leading-none tabular-nums">{formatFixed(Math.abs(left))}</b>
            <span className="text-xs leading-tight text-muted-foreground">{left >= 0 ? "kcal por comer" : "kcal por encima"}</span>
          </div>
        </div>
        <div className="flex min-w-0 grow flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {formatFixed(t.kcal)} de {formatFixed(ctx.goals.kcal)} kcal{burned ? ` · ~${formatFixed(burned)} quemadas` : ""}
          </p>
          <p className="text-sm">
            <b>Objetivo de hoy: {formatFixed(adjusted.kcal)} kcal</b>{" "}
            <span className="text-muted-foreground">
              {adjusted.kcal !== adjusted.fixed ? `(ajustado; fijo ${formatFixed(adjusted.fixed)})` : "(igual que el fijo)"}
            </span>
          </p>
          {adjusted.warning ? (
            <p className="text-sm" style={{ color: "var(--warn)" }}>
              {adjusted.warning}
            </p>
          ) : null}
          <Macro label="Proteína" value={t.protein} goal={ctx.goals.protein} color="var(--gym)" />
          <Macro label="Hidratos" value={t.carbs} goal={ctx.goals.carbs} color="var(--food)" />
          <Macro label="Grasa" value={t.fat} goal={ctx.goals.fat} color="var(--body)" />
        </div>
      </section>

      <Suspense fallback={<BlockSkeleton />}>
        <GoalsLoader supabase={supabase} userId={userId} today={today} />
      </Suspense>

      <h2 className={h2}>Empezar</h2>
      <QuickActions userId={userId} lastWeight={weight} />

      <h2 className={h2}>Esta semana</h2>
      <dl className="grid grid-cols-3 gap-2">
        {(
          [
            [String(week.workouts), week.workouts === 1 ? "entreno" : "entrenos"],
            [formatFixed(week.km, 1), "km"],
            [formatFixed(week.minutes), "minutos"],
          ] as const
        ).map(([v, l]) => (
          <div key={l} className="flex flex-col-reverse rounded-[18px] border border-line bg-surface p-3 text-center">
            <dt className="text-sm text-muted-foreground">{l}</dt>
            <dd className="font-heading text-4xl font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {prep.planned || prepToday.length ? (
        <Link href="/comida" className="mt-2 flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface p-4 hover:bg-surface-2">
          <span>
            <b>Meal prep seguido</b>
            <br />
            <span className="text-sm text-muted-foreground">
              {prep.followed} de {prep.planned} {prep.planned === 1 ? "comida planificada" : "comidas planificadas"}
              {prepToday.length ? ` · hoy: ${prepToday.map((p) => p.name).join(", ")}` : ""}
            </span>
          </span>
          <span className="font-heading text-4xl font-bold tabular-nums text-food">
            {prep.followed}/{prep.planned}
          </span>
        </Link>
      ) : null}

      {adh.total ? (
        <Link href="/comida" className="mt-2 flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface p-4 hover:bg-surface-2">
          <span>
            <b>Plan de alimentación</b>
            <br />
            <span className="text-sm text-muted-foreground">
              {adh.done} de {adh.total} comidas cumplidas · objetivo {ctx.adherenceTarget} %
            </span>
          </span>
          <span className="font-heading text-4xl font-bold tabular-nums" style={{ color: good ? "var(--food)" : "var(--warn)" }}>
            {adh.pct} %
          </span>
        </Link>
      ) : null}

      {monday ? null : (
        <div className="mt-7">
          <Suspense fallback={<BlockSkeleton />}>
            <WeeklyLoader supabase={supabase} userId={userId} today={today} />
          </Suspense>
        </div>
      )}

      <h2 className={h2}>Calendario</h2>
      <MonthCalendar month={month} today={today} days={activeDays(workouts, activities)} />

      <h2 className={h2}>Lo último</h2>
      {recent.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
          {recent.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                <i aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{r.title}</span>
                  <span className="text-sm text-muted-foreground">{r.sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-muted-foreground">
          Cuando entrenes o salgas a correr aparecerá aquí.
        </p>
      )}
    </>
  );
}

/** Tarjeta de metas (tanda 6): progreso de las metas activas del año. */
async function GoalsLoader({ supabase, userId, today }: { supabase: Parameters<typeof getWeeklyReport>[0]; userId: string; today: string }) {
  const year = Number(today.slice(0, 4));
  const [items, years] = await Promise.all([getGoalsWithProgress(supabase, userId, year, today), getGoalYears(supabase, userId)]);
  const review = today.slice(5, 7) === "01" && years.includes(year - 1);
  // Las 3 metas sin cumplir más cerca de conseguirse.
  const shown = closestGoals(items, 3);
  return (
    <section aria-labelledby="metas-title" className="mt-3 overflow-hidden rounded-[18px] border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="metas-title" className="font-heading text-2xl font-bold">
          Metas {year}
        </h2>
        <Link href="/metas" className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
          {items.length ? "Ver todas" : "Crear metas"}
        </Link>
      </div>
      {review ? (
        <Link href={`/metas/revision?anio=${year - 1}`} className="mt-1 block rounded-xl bg-food/10 p-3 font-semibold text-food hover:bg-food/15">
          Revisa tus metas de {year - 1} y cópialas a {year} →
        </Link>
      ) : null}
      {items.length ? (
        <>
          <p className="text-sm text-muted-foreground">{goalsSummaryText(goalsSummary(items))}</p>
          {shown.length ? (
            <ul className="-mx-4 mt-3 -mb-4 divide-y divide-line border-t border-line">
              {shown.map(({ goal, progress }) => (
                <li key={goal.id}>
                  <Link href={`/metas?meta=${goal.id}`} className={goalRowClass}>
                    <GoalRowContent goal={goal} progress={progress} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[15px] font-semibold text-food">¡Has cumplido todas tus metas de {year}!</p>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          Ponte metas para este año: bajar 2 kg, correr 100 km, entrenar 3 veces por semana… Pulso calcula el progreso con lo que ya registras.
        </p>
      )}
    </section>
  );
}

/** Resumen de la semana pasada (tanda 4). Dentro de la caché privada de la pantalla. */
async function WeeklyLoader({ supabase, userId, today }: { supabase: Parameters<typeof getWeeklyReport>[0]; userId: string; today: string }) {
  const report = await getWeeklyReport(supabase, userId, today);
  return <WeeklySummaryCard report={report} today={today} />;
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between gap-2 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatFixed(value)} / {formatFixed(goal)} g
        </span>
      </div>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(goal)} aria-valuenow={Math.round(value)} className="h-2 overflow-hidden rounded-full bg-surface-2">
        <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}
