import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { BarChart, ChartCard, LineChart } from "@/components/charts";
import { ExcelButton } from "@/components/excel-button";
import { PageHeader } from "@/components/page-header";
import { KpiGrid, reportH2 } from "@/components/report-ui";
import { PeriodToggle, SECTION_TABS, SectionTabs } from "@/components/section-tabs";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { madridToday } from "@/lib/logic/dates";
import { GOAL_TYPE_LABEL, goalTypeOf, periodSummary } from "@/lib/logic/nutrition";
import { lastPeriods, parseReportView } from "@/lib/logic/periods";
import { getNutritionContext, getRangeData, planTargets } from "../data";

export const metadata: Metadata = { title: "Informes de comida" };

export default function ComidaInformesPage({ searchParams }: PageProps<"/comida/informes">) {
  return (
    <>
      <PageHeader title="Comida" subtitle="Informes de tu plan." color="var(--food)" />
      <SectionTabs tabs={SECTION_TABS.comida} current="/comida/informes" color="var(--food)" />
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

const r0 = (v: number | null | undefined) => (v == null ? null : Math.round(v));

/** Datos + render en `"use cache: private"` (como el resto de pestañas). */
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
  const [ctx, food] = await Promise.all([getNutritionContext(supabase, userId), getRangeData(supabase, userId, from, to)]);
  const plan = planTargets(ctx.plan);
  const nut = periods.map((p) => periodSummary({ from: p.from, to: p.to, today, data: food, goals: ctx.goals, plan, freePerWeek: ctx.freePerWeek }));
  const cur = nut[nut.length - 1]!;
  const prev = nut[nut.length - 2]!;
  const g = ctx.goals;
  const per = wk ? "semana" : "mes";

  const sheets = [
    {
      name: wk ? "Por semana" : "Por mes",
      rows: [
        [
          "Periodo",
          "Cumplimiento del plan (%)",
          "Comidas cumplidas",
          "Comidas con estado",
          "Días en objetivo",
          "Días fuera",
          "Días con comida libre",
          "Días en objetivo (%)",
          "Kcal (media diaria)",
          "Proteína (g, media)",
          "Hidratos (g, media)",
          "Grasa (g, media)",
          "Balance frente al objetivo (kcal)",
        ],
        ...periods.map((p, i) => {
          const n = nut[i]!;
          return [
            p.title,
            n.meals.pct,
            n.meals.done,
            n.meals.total,
            n.ok,
            n.no,
            n.free,
            n.dayPct,
            r0(n.avg?.kcal),
            r0(n.avg?.protein),
            r0(n.avg?.carbs),
            r0(n.avg?.fat),
            n.balanceDays ? Math.round(n.balance) : null,
          ];
        }),
      ],
    },
    {
      name: "Objetivo",
      rows: [
        ["Tipo de objetivo", GOAL_TYPE_LABEL[goalTypeOf(g)]],
        ["Kcal al día", g.kcal],
        ["Proteína (g)", g.protein],
        ["Hidratos (g)", g.carbs],
        ["Grasa (g)", g.fat],
        ["Cumplimiento objetivo (%)", ctx.adherenceTarget],
      ],
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodToggle base="/comida/informes" vista={vista} />
        <ExcelButton filename={`pulso-comida-${vista}-${today}`} sheets={sheets} />
      </div>

      <h2 className={reportH2}>{wk ? "Esta semana" : "Este mes"}</h2>
      <KpiGrid
        week={wk}
        kpis={[
          { v: cur.meals.pct ?? 0, p: prev.meals.pct ?? 0, l: "de comidas cumplidas", unit: "%" },
          { v: cur.ok, p: prev.ok, l: "días en objetivo" },
          { v: cur.avg?.kcal ?? 0, p: prev.avg?.kcal ?? 0, l: "kcal de media al día" },
          { v: cur.avg?.protein ?? 0, p: prev.avg?.protein ?? 0, l: "g de proteína de media" },
        ]}
      />

      <h2 className={reportH2}>Cumplimiento</h2>
      <div className="flex flex-col gap-3">
        <ChartCard title="Cumplimiento del plan" sub="% de comidas cumplidas">
          <LineChart
            labels={labels}
            titles={titles}
            label="Cumplimiento del plan de comidas"
            unit="%"
            zero
            trend
            goal={ctx.adherenceTarget}
            goalLabel={`Objetivo ${ctx.adherenceTarget} %`}
            empty="Marca tus comidas para ver el cumplimiento"
            series={[{ name: "Cumplimiento", color: "var(--food)", values: nut.map((n) => n.meals.pct) }]}
          />
        </ChartCard>
        <ChartCard title="Días en objetivo" sub={`días por ${per}`} note="Solo cuentan los días completos (las tres comidas anotadas o marcadas).">
          <BarChart
            labels={labels}
            titles={titles}
            label="Días dentro, fuera y con comida libre"
            series={[
              { name: "Dentro", color: "var(--food)", values: nut.map((n) => n.ok) },
              { name: "Fuera", color: "var(--warn)", values: nut.map((n) => n.no) },
              { name: "Con libre", color: "var(--muted-ink)", values: nut.map((n) => n.free) },
            ]}
            empty="Completa días para ver cuántos cumples"
          />
        </ChartCard>
      </div>

      <h2 className={reportH2}>Calorías y macros</h2>
      <div className="flex flex-col gap-3">
        <ChartCard title="Calorías" sub="media diaria de los días registrados">
          <LineChart
            labels={labels}
            titles={titles}
            label="Calorías, media diaria"
            unit="kcal"
            trend
            goal={g.kcal}
            goalLabel={`Objetivo ${g.kcal} kcal`}
            empty="Registra comidas para ver la tendencia"
            series={[{ name: "Kcal", color: "var(--food)", values: nut.map((n) => r0(n.avg?.kcal)) }]}
          />
        </ChartCard>
        <ChartCard title="Macros" sub="g, media diaria frente al objetivo" note="Toca un punto: verás el valor de los tres macros en ese periodo.">
          {(
            [
              ["Proteína", "protein", g.protein, "var(--gym)"],
              ["Hidratos", "carbs", g.carbs, "var(--food)"],
              ["Grasa", "fat", g.fat, "var(--body)"],
            ] as const
          ).map(([name, key, goal, color]) => (
            <div key={key} className="mt-2 first:mt-0">
              <b className="text-[15px]">{name}</b>
              <LineChart
                labels={labels}
                titles={titles}
                label={`${name}, media diaria`}
                unit="g"
                height={140}
                syncId="macros"
                goal={goal}
                goalLabel={`Objetivo ${goal} g`}
                empty="Registra comidas para ver la tendencia"
                series={[{ name, color, values: nut.map((n) => r0(n.avg?.[key])) }]}
              />
            </div>
          ))}
        </ChartCard>
        <ChartCard
          title="Balance"
          sub="kcal frente al objetivo"
          note="Suma de lo que comiste por encima (+) o por debajo (−) de tu objetivo en los días completos."
        >
          <BarChart
            labels={labels}
            titles={titles}
            label="Balance de kcal frente al objetivo"
            unit="kcal"
            series={[{ name: "Balance", color: "var(--food)", values: nut.map((n) => (n.balanceDays ? Math.round(n.balance) : null)) }]}
            empty="Completa días para ver el balance"
          />
        </ChartCard>
      </div>
    </>
  );
}
