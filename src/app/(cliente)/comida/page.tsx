import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { addDays, formatKeyLong, formatKeyShort, isDayKey, madridToday } from "@/lib/logic/dates";
import { evaluateDay, MEALS, periodRange, type DayEval, type Goals, type PeriodKind } from "@/lib/logic/nutrition";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { MealsSection } from "./_components/meals-section";
import { SummaryCard } from "./_components/summary-card";
import { DAY_STATUS, panelClass } from "./_components/ui";
import { getDayEntries, getFoodCatalog, getNutritionContext, getRangeData, planTargets } from "./data";
import { comidaHref, type ComidaParams } from "./href";

export const metadata: Metadata = { title: "Comida" };

const KINDS: Record<string, PeriodKind> = { semana: "week", mes: "month", anio: "year" };

export default function ComidaPage({ searchParams }: PageProps<"/comida">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Comida" subtitle="Tus comidas y tu plan." color="var(--food)" />
          <p className="text-muted-foreground" role="status">
            Cargando…
          </p>
        </>
      }
    >
      <Comida searchParams={searchParams} />
    </Suspense>
  );
}

async function Comida({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // «Hoy» depende del momento de la petición: nunca se prerenderiza.
  await connection();
  const today = madridToday();
  const rawDay = typeof sp.dia === "string" ? sp.dia : "";
  const day = isDayKey(rawDay) && rawDay <= today ? rawDay : today;
  const vista = typeof sp.vista === "string" && sp.vista in KINDS ? sp.vista : "semana";
  const kind = KINDS[vista]!;
  const off = Math.max(-520, Math.min(0, Math.trunc(Number(sp.periodo)) || 0));
  const params: ComidaParams = { dia: day, vista, periodo: off, today };

  const { supabase, userId } = await requireUser();
  const period = periodRange(kind, off, today);
  const [ctx, entries, dayData, rangeData, catalog] = await Promise.all([
    getNutritionContext(supabase, userId),
    getDayEntries(supabase, userId, day),
    getRangeData(supabase, userId, day, addDays(day, 1)),
    getRangeData(supabase, userId, period.from, period.to),
    getFoodCatalog(supabase, userId, today),
  ]);
  const plan = planTargets(ctx.plan);
  const evalDay = evaluateDay(dayData[day] ?? { entries: [], marks: {} }, ctx.goals, plan);
  const isToday = day === today;

  return (
    <>
      <PageHeader
        title="Comida"
        subtitle={isToday ? "Hoy" : formatKeyLong(day).replace(/^./, (c) => c.toUpperCase())}
        color="var(--food)"
      />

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

      <DayTotals evalDay={evalDay} goals={ctx.goals} />

      <SummaryCard
        params={params}
        period={period}
        data={rangeData}
        goals={ctx.goals}
        plan={plan}
        freePerWeek={ctx.freePerWeek}
        adherenceTarget={ctx.adherenceTarget}
      />

      <MealsSection
        key={day}
        day={day}
        entries={entries}
        evalDay={evalDay}
        plan={ctx.plan}
        foods={catalog.foods}
        recentIds={catalog.recentIds}
        defaultMeal={isToday ? currentMeal() : "lunch"}
      />
    </>
  );
}

/** Toma por defecto según la hora de Madrid (como en v1). */
function currentMeal() {
  const h = Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hour12: false, timeZone: "Europe/Madrid" }).format(new Date()));
  return h < 11 ? MEALS[0] : h < 17 ? MEALS[1] : MEALS[2];
}

function DayTotals({ evalDay, goals }: { evalDay: DayEval; goals: Goals }) {
  const t = evalDay.totals;
  const over = t.kcal > goals.kcal;
  const st = evalDay.status ? DAY_STATUS[evalDay.status] : null;
  return (
    <section aria-label="Total del día" className={cn(panelClass, "mt-3")}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="font-heading text-5xl leading-none font-bold tabular-nums">{formatFixed(t.kcal)}</div>
          <div className="text-[15px] text-muted-foreground">de {formatFixed(goals.kcal)} kcal</div>
          <Link href="/ajustes#objetivos" className="mt-1 inline-flex min-h-11 items-center font-semibold text-food underline-offset-4 hover:underline">
            Cambiar objetivo
          </Link>
        </div>
        <div className="text-right">
          <div className="text-3xl font-semibold tabular-nums" style={{ color: over ? "var(--warn)" : "var(--food)" }}>
            {formatFixed(Math.abs(goals.kcal - t.kcal))}
          </div>
          <div className="text-[15px] text-muted-foreground">{over ? "por encima" : "restantes"}</div>
        </div>
      </div>
      <Bar value={t.kcal} max={goals.kcal} color="var(--food)" className="my-3" label="Calorías del día" />
      <div className="flex flex-col gap-2.5">
        <MacroBar label="Proteína" value={t.protein} goal={goals.protein} color="var(--gym)" />
        <MacroBar label="Hidratos" value={t.carbs} goal={goals.carbs} color="var(--food)" />
        <MacroBar label="Grasa" value={t.fat} goal={goals.fat} color="var(--body)" />
      </div>
      {st ? (
        <p className="mt-3" style={{ color: st.color }}>
          <b>{st.label}</b>{" "}
          <span className="text-sm text-muted-foreground">
            · {evalDay.status === "open" ? "Faltan tomas por anotar o marcar" : evalDay.why}
          </span>
        </p>
      ) : null}
    </section>
  );
}

function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatFixed(value)} / {formatFixed(goal)} g
        </span>
      </div>
      <Bar value={value} max={goal} color={color} label={label} />
    </div>
  );
}

function Bar({ value, max, color, className, label }: { value: number; max: number; color: string; className?: string; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      className={cn("h-2.5 overflow-hidden rounded-full bg-surface-2", className)}
    >
      <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
