import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { BarChart, ChartCard, LineChart } from "@/components/charts";
import { ExcelButton } from "@/components/excel-button";
import { PageHeader } from "@/components/page-header";
import { BarList, KpiGrid, reportH2 } from "@/components/report-ui";
import { PeriodToggle, SECTION_TABS, SectionTabs } from "@/components/section-tabs";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { madridToday, madridToIso } from "@/lib/logic/dates";
import { lastPeriods, parseReportView } from "@/lib/logic/periods";
import { periodActivityStats } from "@/lib/logic/reports";
import { muscleGroupFrequency } from "@/lib/logic/section-reports";
import { MUSCLE_GROUP_LABEL, MUSCLE_GROUPS } from "@/lib/validation/training";
import { periodSummary } from "@/lib/logic/nutrition";
import { getNutritionContext, getRangeData, planTargets } from "../../comida/data";
import { getWorkoutsLite } from "../../hoy/data";
import { getStrength, getWorkoutGroups } from "./data";
import { StrengthCard } from "./strength-card";

export const metadata: Metadata = { title: "Informes de entrenamiento" };

export default function EntrenarInformesPage({ searchParams }: PageProps<"/entrenar/informes">) {
  return (
    <>
      <PageHeader title="Entrenar" subtitle="Informes de gimnasio." color="var(--gym)" />
      <SectionTabs tabs={SECTION_TABS.entrenar} current="/entrenar/informes" color="var(--gym)" />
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
  const [workouts, groups, strength, ctx, food] = await Promise.all([
    getWorkoutsLite(supabase, userId, from, to),
    getWorkoutGroups(supabase, userId, madridToIso(from, "00:00")!, madridToIso(to, "00:00")!),
    getStrength(supabase, userId),
    getNutritionContext(supabase, userId),
    getRangeData(supabase, userId, from, to),
  ]);
  // Proteína media de cada periodo (antes en la pestaña Informes): solo días con comidas.
  const plan = planTargets(ctx.plan);
  const protein = periods.map((p) => {
    const avg = periodSummary({ from: p.from, to: p.to, today, data: food, goals: ctx.goals, plan, freePerWeek: ctx.freePerWeek }).avg?.protein;
    return avg == null ? null : Math.round(avg);
  });

  const st = periodActivityStats(periods, workouts, []);
  const cur = st[st.length - 1]!;
  const prev = st[st.length - 2]!;
  const freq = muscleGroupFrequency(periods, groups, MUSCLE_GROUPS);
  const groupRows = MUSCLE_GROUPS.map((g) => {
    const total = freq[g]!.reduce((a, b) => a + b, 0);
    return { g, label: MUSCLE_GROUP_LABEL[g], total, avg: total / periods.length, current: freq[g]![periods.length - 1]! };
  })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
  const per = wk ? "semana" : "mes";

  const sheets = [
    {
      name: wk ? "Por semana" : "Por mes",
      rows: [
        ["Periodo", "Sesiones", "Horas", "Volumen (kg)", ...MUSCLE_GROUPS.map((g) => `Sesiones de ${MUSCLE_GROUP_LABEL[g].toLowerCase()}`)],
        ...periods.map((p, i) => [
          p.title,
          st[i]!.gym,
          Math.round((st[i]!.gymMinutes / 60) * 10) / 10,
          Math.round(st[i]!.volume),
          ...MUSCLE_GROUPS.map((g) => freq[g]![i]!),
        ]),
      ],
    },
    {
      name: "Progreso por ejercicio",
      rows: [
        ["Ejercicio", "Sesión", "1RM estimado (kg) o repeticiones máx.", "Peso máximo (kg)"],
        ...strength.flatMap((e) => e.labels.map((l, i) => [e.name, l, e.values[i] ?? null, e.topKg[i] ?? null])),
      ],
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodToggle base="/entrenar/informes" vista={vista} />
        <ExcelButton filename={`pulso-entrenar-${vista}-${today}`} sheets={sheets} />
      </div>

      <h2 className={reportH2}>{wk ? "Esta semana" : "Este mes"}</h2>
      <KpiGrid
        week={wk}
        kpis={[
          { v: cur.gym, p: prev.gym, l: "sesiones" },
          { v: cur.gymMinutes / 60, p: prev.gymMinutes / 60, l: "horas", d: 1 },
          { v: cur.volume / 1000, p: prev.volume / 1000, l: "toneladas movidas", d: 1, unit: "t" },
          { v: cur.gym ? cur.gymMinutes / cur.gym : 0, p: prev.gym ? prev.gymMinutes / prev.gym : 0, l: "min por sesión" },
        ]}
      />

      <h2 className={reportH2}>Sesiones y volumen</h2>
      <div className="flex flex-col gap-3">
        <ChartCard title="Sesiones" sub={`por ${per}`}>
          <BarChart
            labels={labels}
            titles={titles}
            label="Sesiones de gimnasio"
            series={[{ name: "Sesiones", color: "var(--gym)", values: st.map((x) => x.gym) }]}
            empty="Aún no hay entrenos registrados"
          />
        </ChartCard>
        <ChartCard title="Volumen" sub="kg movidos (kg × repeticiones)">
          <BarChart
            labels={labels}
            titles={titles}
            label="Volumen de gimnasio en kg"
            unit="kg"
            series={[{ name: "Volumen", color: "var(--gym)", values: st.map((x) => Math.round(x.volume)) }]}
            empty="Aún no hay entrenos registrados"
          />
        </ChartCard>
      </div>

      <h2 className={reportH2}>Entrenamiento y proteína</h2>
      <ChartCard title={`Volumen por ${per}`} sub="kg movidos" note="Debajo, la proteína media de esos mismos días. Toca un punto para ver los dos valores.">
        <BarChart
          labels={labels}
          titles={titles}
          label="Volumen de gimnasio"
          unit="kg"
          syncId="fuerza"
          series={[{ name: "Volumen", color: "var(--gym)", values: st.map((x) => Math.round(x.volume)) }]}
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
            series={[{ name: "Proteína", color: "var(--gym)", values: protein }]}
            empty="Registra comidas para ver la proteína"
          />
        </div>
      </ChartCard>

      <h2 className={reportH2}>Progreso por ejercicio</h2>
      <StrengthCard exercises={strength} />

      <h2 className={reportH2}>Frecuencia por grupo muscular</h2>
      <ChartCard
        title={`Sesiones por ${per}`}
        sub={`media de las últimas 12 ${wk ? "semanas" : "meses"}`}
        note="Cuántas sesiones trabajaron cada grupo (una sesión cuenta una vez por grupo)."
      >
        {groupRows.length ? (
          <BarList
            color="var(--gym)"
            rows={groupRows.map((r) => ({
              label: r.label,
              value: r.avg,
              detail: `${r.avg.toLocaleString("es-ES", { maximumFractionDigits: 1 })} por ${per} · ${r.current} ${wk ? "esta semana" : "este mes"}`,
            }))}
          />
        ) : (
          <p className="text-[15px] text-muted-foreground">Aún no hay entrenos con ejercicios registrados.</p>
        )}
      </ChartCard>
    </>
  );
}
