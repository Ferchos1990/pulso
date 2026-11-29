import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart, LineChart } from "@/components/charts";
import { PageHeader } from "@/components/page-header";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { sportOf } from "@/lib/logic/activity";
import { periodAverages } from "@/lib/logic/body";
import { madridToday } from "@/lib/logic/dates";
import { periodSummary } from "@/lib/logic/nutrition";
import { lastPeriods, type SeriesKind } from "@/lib/logic/periods";
import { deltaLabel, periodActivityStats, sportBreakdown } from "@/lib/logic/reports";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { getNutritionContext, getRangeData, planTargets } from "../comida/data";
import { getBodyEntries } from "../cuerpo/data";
import { getActivitiesLite, getWorkoutsLite } from "../hoy/data";
import { StrengthCard } from "./_components/strength-card";
import { getStrength } from "./data";
import { ScreenSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Informes" };

const VIEWS: Record<string, SeriesKind> = { semanal: "week", mensual: "month" };
const h2 = "mt-8 mb-3 font-heading text-2xl font-bold";
const panel = "rounded-[18px] border border-line bg-surface p-4";

export default function InformesPage({ searchParams }: PageProps<"/informes">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Informes" subtitle="Tu evolución." />
          <ScreenSkeleton cards={3} />
        </>
      }
    >
      <Informes searchParams={searchParams} />
    </Suspense>
  );
}

async function Informes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <InformesScreen sp={{ ...sp }} />;
}

/**
 * Pantalla completa (datos + render) en `"use cache: private"`: vive solo en la memoria del
 * navegador de este usuario (5 min), así la pestaña se precarga y volver a ella es inmediato.
 * Guardar cualquier cambio (server actions con revalidatePath) invalida esta caché.
 */
async function InformesScreen({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const vista = typeof sp.vista === "string" && sp.vista in VIEWS ? sp.vista : "semanal";
  const kind = VIEWS[vista]!;
  const wk = kind === "week";
  const today = madridToday();
  const periods = lastPeriods(kind, 12, today);
  const from = periods[0]!.from;
  const to = periods[periods.length - 1]!.to;
  const labels = periods.map((p) => p.label);

  const { supabase, userId } = await requireSessionUser();
  const [workouts, activities, ctx, food, body, strength] = await Promise.all([
    getWorkoutsLite(supabase, userId, from, to),
    getActivitiesLite(supabase, userId, from, to),
    getNutritionContext(supabase, userId),
    getRangeData(supabase, userId, from, to),
    getBodyEntries(supabase, userId),
    getStrength(supabase, userId),
  ]);

  const st = periodActivityStats(periods, workouts, activities);
  const cur = st[st.length - 1]!;
  const prev = st[st.length - 2]!;
  const plan = planTargets(ctx.plan);
  const nut = periods.map((p) =>
    periodSummary({ from: p.from, to: p.to, today, data: food, goals: ctx.goals, plan, freePerWeek: ctx.freePerWeek }),
  );
  const weight = periodAverages(body, periods, "weight");
  const waist = periodAverages(body, periods, "waist");
  const wFirst = weight.find((v) => v != null);
  const wLast = [...weight].reverse().find((v) => v != null);
  const sports = sportBreakdown(activities);

  const kpis = [
    { v: cur.activeDays, p: prev.activeDays, l: "días activos", d: 0 },
    { v: cur.gym, p: prev.gym, l: "entrenos de gimnasio", d: 0 },
    { v: (cur.gymMinutes + cur.otherMinutes) / 60, p: (prev.gymMinutes + prev.otherMinutes) / 60, l: "horas de ejercicio", d: 1 },
    { v: cur.km, p: prev.km, l: "km recorridos", d: 1 },
  ];

  return (
    <>
      <PageHeader title="Informes" subtitle={`Últimas 12 ${wk ? "semanas" : "meses"}`} />
      <nav aria-label="Vista" className="flex gap-2">
        {Object.entries({ semanal: "Semanal", mensual: "Mensual" }).map(([k, l]) => (
          <Link
            key={k}
            href={`/informes?vista=${k}`}
            scroll={false}
            aria-current={vista === k ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[15px] font-semibold hover:bg-surface-2",
              vista === k && "border-ink bg-ink text-surface hover:bg-ink",
            )}
          >
            {l}
          </Link>
        ))}
      </nav>

      <h2 className={h2}>{wk ? "Esta semana" : "Este mes"}</h2>
      <dl className="grid grid-cols-2 gap-2">
        {kpis.map((k) => {
          const d = deltaLabel(k.v, k.p, k.d);
          return (
            <div key={k.l} className="flex flex-col-reverse rounded-[18px] border border-line bg-surface p-3">
              <dt className="text-sm text-muted-foreground">
                {k.l}
                <span className="block text-sm font-semibold" style={{ color: d.sign > 0 ? "var(--food)" : d.sign < 0 ? "var(--warn)" : undefined }}>
                  {d.text} vs {wk ? "semana pasada" : "mes pasado"}
                </span>
              </dt>
              <dd className="font-heading text-4xl font-bold tabular-nums">{formatFixed(k.v, k.d)}</dd>
            </div>
          );
        })}
      </dl>

      <h2 className={h2}>Actividad</h2>
      <div className="flex flex-col gap-3">
        <Chart title="Sesiones" sub={`por ${wk ? "semana" : "mes"}`}>
          <BarChart
            labels={labels}
            label="Sesiones de gimnasio y otras actividades"
            series={[
              { name: "Gimnasio", color: "var(--gym)", values: st.map((x) => x.gym) },
              { name: "Otras actividades", color: "var(--move)", values: st.map((x) => x.other) },
            ]}
          />
        </Chart>
        <Chart title="Tiempo de ejercicio" sub="horas">
          <BarChart
            labels={labels}
            label="Horas de ejercicio"
            unit="h"
            decimals={1}
            series={[
              { name: "Gimnasio", color: "var(--gym)", values: st.map((x) => x.gymMinutes / 60) },
              { name: "Otras actividades", color: "var(--move)", values: st.map((x) => x.otherMinutes / 60) },
            ]}
          />
        </Chart>
        <Chart title="Distancia" sub="km">
          <BarChart
            labels={labels}
            label="Kilómetros recorridos"
            unit="km"
            decimals={1}
            empty="Sin actividades con distancia"
            series={[{ name: "km", color: "var(--move)", values: st.map((x) => x.km) }]}
          />
        </Chart>
        {sports.length ? (
          <section aria-label="Por deporte">
            <h3 className="mb-2 text-lg font-bold">Por deporte · últimas 12 {wk ? "semanas" : "meses"}</h3>
            <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
              {sports.map((s) => (
                <li key={s.sport} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                  <i aria-hidden className="size-2.5 shrink-0 rounded-full bg-move" />
                  <span className="flex flex-col">
                    <span className="font-semibold">{sportOf(s.sport).name}</span>
                    <span className="text-sm text-muted-foreground">
                      {s.sessions} {s.sessions === 1 ? "sesión" : "sesiones"} · {formatFixed(s.minutes / 60, 1)} h
                      {s.km ? ` · ${formatFixed(s.km, 1)} km` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <h2 className={h2}>Fuerza</h2>
      <div className="flex flex-col gap-3">
        <Chart title="Volumen de gimnasio" sub="kg movidos">
          <BarChart
            labels={labels}
            label="Volumen de gimnasio en kg"
            unit="kg"
            empty="Aún no hay entrenos registrados"
            series={[{ name: "kg", color: "var(--gym)", values: st.map((x) => x.volume) }]}
          />
        </Chart>
        <StrengthCard exercises={strength} />
      </div>

      <h2 className={h2}>Nutrición</h2>
      <div className="flex flex-col gap-3">
        <Chart title="Cumplimiento del plan" sub="% de comidas cumplidas">
          <LineChart
            labels={labels}
            label="Cumplimiento del plan de comidas"
            unit="%"
            zero
            goal={ctx.adherenceTarget}
            goalLabel={`Objetivo ${ctx.adherenceTarget} %`}
            empty="Marca tus comidas para ver el cumplimiento"
            series={[{ name: "Cumplimiento", color: "var(--food)", values: nut.map((n) => n.meals.pct) }]}
          />
        </Chart>
        <Chart title="Calorías" sub="media diaria de los días registrados">
          <LineChart
            labels={labels}
            label="Calorías, media diaria"
            unit="kcal"
            goal={ctx.goals.kcal}
            goalLabel="Objetivo"
            empty="Registra comidas para ver la tendencia"
            series={[{ name: "kcal", color: "var(--food)", values: nut.map((n) => (n.avg ? Math.round(n.avg.kcal) : null)) }]}
          />
        </Chart>
        <Chart title="Proteína" sub="g, media diaria">
          <LineChart
            labels={labels}
            label="Proteína, media diaria"
            unit="g"
            goal={ctx.goals.protein}
            goalLabel="Objetivo"
            empty="Registra comidas para ver la tendencia"
            series={[{ name: "Proteína", color: "var(--gym)", values: nut.map((n) => (n.avg ? Math.round(n.avg.protein) : null)) }]}
          />
        </Chart>
      </div>

      <h2 className={h2}>Cuerpo</h2>
      <div className="flex flex-col gap-3">
        <Chart
          title="Peso medio"
          sub={
            wFirst != null && wLast != null && wFirst !== wLast
              ? `${wLast - wFirst > 0 ? "+" : "−"}${formatFixed(Math.abs(wLast - wFirst), 1)} kg en el periodo`
              : "kg"
          }
        >
          <LineChart
            labels={labels}
            label="Peso medio"
            unit="kg"
            decimals={1}
            connect
            empty="Registra tu peso para ver la tendencia"
            series={[{ name: "Peso", color: "var(--body)", values: weight }]}
          />
        </Chart>
        <Chart title="Cintura" sub="cm">
          <LineChart
            labels={labels}
            label="Cintura"
            unit="cm"
            decimals={1}
            connect
            empty="Registra la cintura para ver la tendencia"
            series={[{ name: "Cintura", color: "var(--body)", values: waist }]}
          />
        </Chart>
        <Link href="/cuerpo" className="flex h-12 items-center justify-center rounded-xl border border-line bg-surface font-semibold hover:bg-surface-2">
          Ver todas las medidas
        </Link>
      </div>
    </>
  );
}

function Chart({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={panel}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <b className="text-lg">{title}</b>
        <span className="text-sm text-muted-foreground">{sub}</span>
      </div>
      {children}
    </section>
  );
}
