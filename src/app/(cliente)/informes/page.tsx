import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart, ChartCard, LineChart } from "@/components/charts";
import { ExcelButton } from "@/components/excel-button";
import { PageHeader } from "@/components/page-header";
import { reportH2 } from "@/components/report-ui";
import { PeriodToggle } from "@/components/section-tabs";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { DEFAULT_WEIGHT_KG, GYM_MET } from "@/lib/logic/activity";
import { latestWeight, periodAverages } from "@/lib/logic/body";
import { consolidatedInsights, consolidatedSheet, cumulativeBalance, energyRows, type ConsolidatedPeriod } from "@/lib/logic/consolidated";
import { madridToday } from "@/lib/logic/dates";
import { periodSummary } from "@/lib/logic/nutrition";
import { lastPeriods, parseReportView } from "@/lib/logic/periods";
import { periodActivityStats } from "@/lib/logic/reports";
import { exerciseKcalByPeriod } from "@/lib/logic/section-reports";
import { formatFixed } from "@/lib/logic/training";
import { getNutritionContext, getRangeData, planTargets } from "../comida/data";
import { getBodyEntries } from "../cuerpo/data";
import { getActivitiesLite, getWorkoutsLite } from "../hoy/data";

export const metadata: Metadata = { title: "Informes" };

export default function InformesPage({ searchParams }: PageProps<"/informes">) {
  return (
    <>
      <PageHeader title="Informes" subtitle="Cómo se relacionan tu comida, tu ejercicio y tu peso." />
      <Suspense fallback={<ScreenSkeleton cards={3} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <Screen vista={typeof sp.vista === "string" ? sp.vista : ""} />;
}

const SECTIONS = [
  { href: "/entrenar/informes", label: "Entrenar", color: "var(--gym)" },
  { href: "/actividad/informes", label: "Actividad", color: "var(--move)" },
  { href: "/comida/informes", label: "Comida", color: "var(--food)" },
  { href: "/cuerpo/informes", label: "Cuerpo", color: "var(--body)" },
];

/**
 * Consolidado: relaciona las secciones por semana o mes. Pantalla completa en
 * `"use cache: private"`, como el resto de pestañas.
 */
async function Screen({ vista: raw }: { vista: string }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const { vista, kind } = parseReportView(raw);
  const wk = kind === "week";
  const today = madridToday();
  const periods = lastPeriods(kind, 12, today);
  const from = periods[0]!.from;
  const to = periods[periods.length - 1]!.to;
  const labels = periods.map((p) => p.label);
  const titles = periods.map((p) => p.title);

  const { supabase, userId } = await requireSessionUser();
  const [workouts, activities, ctx, food, body] = await Promise.all([
    getWorkoutsLite(supabase, userId, from, to),
    getActivitiesLite(supabase, userId, from, to),
    getNutritionContext(supabase, userId),
    getRangeData(supabase, userId, from, to),
    getBodyEntries(supabase, userId),
  ]);

  const weightKg = latestWeight(body);
  const plan = planTargets(ctx.plan);
  const nut = periods.map((p) => periodSummary({ from: p.from, to: p.to, today, data: food, goals: ctx.goals, plan, freePerWeek: ctx.freePerWeek }));
  const st = periodActivityStats(periods, workouts, activities);
  const burn = exerciseKcalByPeriod(periods, workouts, activities, weightKg);
  const weights = periodAverages(body, periods, "weight");

  const rows: ConsolidatedPeriod[] = periods.map((p, i) => ({
    label: p.label,
    daysElapsed: nut[i]!.days.length,
    kcalIn: nut[i]!.avg?.kcal ?? null,
    kcalBurned: burn[i]!.total,
    balance: nut[i]!.balance,
    balanceDays: nut[i]!.balanceDays,
    adherence: nut[i]!.meals.pct,
    weight: weights[i] ?? null,
    protein: nut[i]!.avg?.protein ?? null,
    volume: st[i]!.volume,
  }));
  const energy = energyRows(rows);
  const cum = cumulativeBalance(rows);
  const insights = consolidatedInsights(rows, { kind, adherenceTarget: ctx.adherenceTarget, proteinGoal: ctx.goals.protein });
  const unit = wk ? "semana" : "mes";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodToggle base="/informes" vista={vista} />
        <ExcelButton
          filename={`pulso-consolidado-${vista}-${today}`}
          sheets={[{ name: wk ? "Por semana" : "Por mes", rows: consolidatedSheet(rows, titles) }]}
        />
      </div>

      <nav aria-label="Informes de cada sección" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-3 font-semibold hover:bg-surface-2"
          >
            <i aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            {s.label}
          </Link>
        ))}
      </nav>

      <h2 className={reportH2}>Qué dicen tus datos</h2>
      <section aria-label="Resumen" className="rounded-[18px] border border-line bg-surface p-4">
        {insights.length ? (
          <ul className="flex list-disc flex-col gap-2 pl-5 text-[16px] leading-snug">
            {insights.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted-foreground">
            Cuando lleves {wk ? "unas semanas" : "unos meses"} registrando comidas, peso y ejercicio, aquí verás cómo se relacionan.
          </p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          Son relaciones que aparecen en tus datos de las últimas 12 {wk ? "semanas" : "meses"}, no una prueba de causa y efecto.
        </p>
      </section>

      <h2 className={reportH2}>Balance energético</h2>
      <ChartCard
        title="Consumidas y quemadas"
        sub="kcal, media diaria"
        note={
          <>
            Las quemadas son una estimación solo del ejercicio: intensidad típica de cada deporte (MET; gimnasio = {GYM_MET}) × tu peso (
            {weightKg ? `${formatFixed(weightKg, 1)} kg` : `${DEFAULT_WEIGHT_KG} kg si no lo has registrado`}) × horas. No incluyen lo que gasta
            tu cuerpo en reposo, así que la diferencia sirve para comparar {wk ? "semanas" : "meses"}, no como tu balance real.
          </>
        }
      >
        <BarChart
          labels={labels}
          titles={titles}
          label="Kcal consumidas y quemadas con ejercicio, media diaria"
          unit="kcal"
          grouped
          syncId="energia"
          series={[
            { name: "Consumidas", color: "var(--food)", values: energy.map((e) => e.kcalIn) },
            { name: "Quemadas con ejercicio", color: "var(--move)", values: energy.map((e) => e.burnedPerDay) },
          ]}
          empty="Registra comidas o ejercicio para ver el balance"
        />
        <div className="mt-4 border-t border-line pt-3">
          <b className="text-[15px]">Diferencia (consumidas − quemadas)</b>
          <LineChart
            labels={labels}
            titles={titles}
            label="Diferencia entre kcal consumidas y quemadas con ejercicio, media diaria"
            unit="kcal"
            height={150}
            syncId="energia"
            goal={ctx.goals.kcal}
            goalLabel={`Tu objetivo: ${ctx.goals.kcal} kcal`}
            series={[{ name: "Diferencia", color: "var(--ink)", values: energy.map((e) => e.net) }]}
            empty="Registra comidas para ver la diferencia"
          />
        </div>
      </ChartCard>

      <h2 className={reportH2}>Peso, balance y cumplimiento</h2>
      <ChartCard
        title={`Peso medio por ${unit}`}
        sub="kg"
        note="Debajo, en las mismas fechas: lo que llevas comido por encima o por debajo de tu objetivo (acumulado) y el % de comidas cumplidas. Toca un punto para verlo todo a la vez."
      >
        <LineChart
          labels={labels}
          titles={titles}
          label="Peso medio"
          unit="kg"
          decimals={1}
          connect
          trend
          syncId="peso"
          series={[{ name: "Peso", color: "var(--body)", values: weights }]}
          empty="Registra tu peso para ver la relación"
        />
        <div className="mt-4 border-t border-line pt-3">
          <b className="text-[15px]">Balance calórico acumulado</b>
          <span className="ml-2 text-sm text-muted-foreground">kcal frente al objetivo</span>
          <BarChart
            labels={labels}
            titles={titles}
            label="Balance de kcal acumulado frente al objetivo"
            unit="kcal"
            height={150}
            syncId="peso"
            series={[{ name: "Balance acumulado", color: "var(--food)", values: cum }]}
            empty="Completa días de comida para ver el balance"
          />
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <b className="text-[15px]">Cumplimiento del plan</b>
          <span className="ml-2 text-sm text-muted-foreground">% de comidas</span>
          <LineChart
            labels={labels}
            titles={titles}
            label="Cumplimiento del plan de comidas"
            unit="%"
            height={150}
            zero
            syncId="peso"
            goal={ctx.adherenceTarget}
            goalLabel={`Objetivo ${ctx.adherenceTarget} %`}
            series={[{ name: "Cumplimiento", color: "var(--food)", values: rows.map((r) => r.adherence) }]}
            empty="Marca tus comidas para ver el cumplimiento"
          />
        </div>
      </ChartCard>

      <h2 className={reportH2}>Entrenamiento y proteína</h2>
      <ChartCard title={`Volumen de gimnasio por ${unit}`} sub="kg movidos" note="Debajo, la proteína media de esos mismos días.">
        <BarChart
          labels={labels}
          titles={titles}
          label="Volumen de gimnasio"
          unit="kg"
          syncId="fuerza"
          series={[{ name: "Volumen", color: "var(--gym)", values: rows.map((r) => Math.round(r.volume)) }]}
          empty="Aún no hay entrenos en estos periodos"
        />
        <div className="mt-4 border-t border-line pt-3">
          <b className="text-[15px]">Proteína media</b>
          <span className="ml-2 text-sm text-muted-foreground">g al día</span>
          <LineChart
            labels={labels}
            titles={titles}
            label="Proteína media diaria"
            unit="g"
            height={150}
            syncId="fuerza"
            goal={ctx.goals.protein}
            goalLabel={`Objetivo ${ctx.goals.protein} g`}
            series={[{ name: "Proteína", color: "var(--gym)", values: rows.map((r) => (r.protein == null ? null : Math.round(r.protein))) }]}
            empty="Registra comidas para ver la proteína"
          />
        </div>
      </ChartCard>
    </>
  );
}
