import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { SECTION_TABS, SectionTabs } from "@/components/section-tabs";
import { getSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { addDays, formatKeyLong, formatKeyShort, isDayKey, madridToday, startOfMonthKey, startOfWeekKey } from "@/lib/logic/dates";
import { adjustedTarget, MEALS, periodRange, type PeriodKind } from "@/lib/logic/nutrition";
import { DayProvider } from "./_components/day-state";
import { DayTotals } from "./_components/day-totals";
import { MealsSection } from "./_components/meals-section";
import { SummaryCard } from "./_components/summary-card";
import { getDayEntries, getFoodCatalog, getNutritionContext, getRangeData, planTargets } from "./data";
import { getSlots } from "@/lib/meal-prep-server";
import { prepAdherence } from "@/lib/logic/meal-prep";
import { comidaHref, type ComidaParams } from "./href";
import { ScreenSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Comida" };

const KINDS: Record<string, PeriodKind> = { semana: "week", mes: "month", anio: "year" };

const headerLink = "inline-flex min-h-11 items-center justify-center rounded-full border border-food/40 px-4 text-[15px] font-semibold text-food hover:bg-food/10";

const FOODS_LINK = (
  <div className="flex flex-col items-stretch gap-1.5">
    <Link href="/comida/meal-prep" className={headerLink}>
      Meal prep
    </Link>
    <Link href="/comida/alimentos" className={headerLink}>
      Alimentos
    </Link>
  </div>
);

export default function ComidaPage({ searchParams }: PageProps<"/comida">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Comida" subtitle="Tus comidas y tu plan." color="var(--food)" action={FOODS_LINK} />
          <SectionTabs tabs={SECTION_TABS.comida} current="/comida" color="var(--food)" />
          <ScreenSkeleton />
        </>
      }
    >
      <Comida searchParams={searchParams} />
    </Suspense>
  );
}

async function Comida({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return <ComidaScreen rawDay={str(sp.dia)} rawVista={str(sp.vista)} rawPeriodo={str(sp.periodo)} />;
}

/**
 * Pantalla completa (datos + render) en `"use cache: private"`: el resultado vive solo en la
 * memoria del navegador de este usuario (5 min). Así la pestaña se precarga y volver a ella es
 * inmediato. Guardar cualquier cambio (server actions con revalidatePath) invalida esta caché.
 */
async function ComidaScreen({ rawDay, rawVista, rawPeriodo }: { rawDay: string; rawVista: string; rawPeriodo: string }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const data = await loadComida(rawDay, rawVista, rawPeriodo);
  if (!data) redirect("/login");
  const { params, day, isToday, ctx, entries, yesterday, marks, plan, period, rangeData, catalog, defaultMeal, adjusted, daySlots, prep } = data;

  return (
    <>
      <PageHeader
        title="Comida"
        subtitle={isToday ? "Hoy" : formatKeyLong(day).replace(/^./, (c) => c.toUpperCase())}
        color="var(--food)"
        action={FOODS_LINK}
      />
      <SectionTabs tabs={SECTION_TABS.comida} current="/comida" color="var(--food)" />

      <nav aria-label="Cambiar de día" className="flex items-center justify-between gap-2">
        <Link
          href={comidaHref(params, { dia: addDays(day, -1) })}
          scroll={false}
          aria-label="Día anterior"
          className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-2xl"
        >
          ‹
        </Link>
        <b className="text-lg">{isToday ? "Hoy" : formatKeyShort(day)}</b>
        {isToday ? (
          <span aria-hidden className="flex size-11 items-center justify-center rounded-full text-2xl opacity-30">
            ›
          </span>
        ) : (
          <Link
            href={comidaHref(params, { dia: addDays(day, 1) })}
            scroll={false}
            aria-label="Día siguiente"
            className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-2xl"
          >
            ›
          </Link>
        )}
      </nav>

      <DayProvider key={day} entries={entries} marks={marks} goals={ctx.goals} plan={plan} adjusted={adjusted}>
      <DayTotals />

      <SummaryCard
        params={params}
        period={period}
        data={rangeData}
        goals={ctx.goals}
        plan={plan}
        adherenceTarget={ctx.adherenceTarget}
        prep={prep}
      />

      <MealsSection
        key={day}
        day={day}
        plan={ctx.plan}
        foods={catalog.foods}
        recentIds={catalog.recentIds}
        defaultMeal={defaultMeal}
        yesterday={yesterday}
        prepSlots={daySlots}
      />
      </DayProvider>
    </>
  );
}

async function loadComida(rawDay: string, rawVista: string, rawPeriodo: string) {
  const session = await getSessionUser();
  if (!session) return null;
  const { supabase, userId } = session;

  const today = madridToday();
  const day = isDayKey(rawDay) && rawDay <= today ? rawDay : today;
  const vista = rawVista in KINDS ? rawVista : "semana";
  const kind = KINDS[vista]!;
  const off = Math.max(-520, Math.min(0, Math.trunc(Number(rawPeriodo)) || 0));
  const params: ComidaParams = { dia: day, vista, periodo: off, today };

  const period = periodRange(kind, off, today);
  // Objetivo ajustado (tanda 6): días pasados de la semana y del mes actuales.
  const weekStart = startOfWeekKey(today);
  const monthStart = startOfMonthKey(today);
  const budgetFrom = weekStart < monthStart ? weekStart : monthStart;
  const [ctx, entries, yesterday, dayData, rangeData, catalog, budgetData, weekSlots] = await Promise.all([
    getNutritionContext(supabase, userId),
    getDayEntries(supabase, userId, day),
    getDayEntries(supabase, userId, addDays(day, -1)),
    getRangeData(supabase, userId, day, addDays(day, 1)),
    getRangeData(supabase, userId, period.from, period.to),
    getFoodCatalog(supabase, userId, today),
    day === today && budgetFrom < today ? getRangeData(supabase, userId, budgetFrom, today) : Promise.resolve({}),
    // Meal prep (tanda 7): las tomas de la semana del resumen (o solo las del día, en mes y año).
    kind === "week" ? getSlots(supabase, userId, period.from, period.to) : getSlots(supabase, userId, day, addDays(day, 1)),
  ]);
  const daySlots = kind === "week" && (day < period.from || day >= period.to)
    ? await getSlots(supabase, userId, day, addDays(day, 1))
    : weekSlots.filter((s) => s.day === day);
  const adh = kind === "week" ? prepAdherence(weekSlots, today) : null;
  const prep = adh && adh.planned ? adh : null;
  const plan = planTargets(ctx.plan);
  const marks = dayData[day]?.marks ?? {};
  const isToday = day === today;
  const adjusted = isToday ? adjustedTarget({ today, data: budgetData, goals: ctx.goals, plan }) : null;
  return { adjusted, params, day, isToday, ctx, entries, yesterday, marks, plan, period, rangeData, catalog, defaultMeal: isToday ? currentMeal() : MEALS[1], daySlots, prep };
}

/** Toma por defecto según la hora de Madrid (como en v1). */
function currentMeal() {
  const h = Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hour12: false, timeZone: "Europe/Madrid" }).format(new Date()));
  return h < 11 ? MEALS[0] : h < 17 ? MEALS[1] : MEALS[2];
}
