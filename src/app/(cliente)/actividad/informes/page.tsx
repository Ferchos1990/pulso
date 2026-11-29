import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { BarChart, ChartCard } from "@/components/charts";
import { ExcelButton } from "@/components/excel-button";
import { PageHeader } from "@/components/page-header";
import { KpiGrid, reportH2 } from "@/components/report-ui";
import { PeriodToggle, SECTION_TABS, SectionTabs } from "@/components/section-tabs";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { madridToday } from "@/lib/logic/dates";
import { dayOf, lastPeriods, parseReportView } from "@/lib/logic/periods";
import { sportSeries, sportTotals, type SportMetric } from "@/lib/logic/section-reports";
import { formatFixed } from "@/lib/logic/training";
import { getActivitiesLite } from "../../hoy/data";
import { getLatestWeight } from "../data";

export const metadata: Metadata = { title: "Informes de actividad" };

/** Tonos del turquesa de Actividad para cada deporte (y gris para «Otros»). */
const SHADES = [
  "var(--move)",
  "color-mix(in oklab, var(--move) 50%, var(--surface))",
  "color-mix(in oklab, var(--move) 50%, var(--ink))",
  "color-mix(in oklab, var(--move) 22%, var(--surface))",
  "var(--muted-ink)",
];

export default function ActividadInformesPage({ searchParams }: PageProps<"/actividad/informes">) {
  return (
    <>
      <PageHeader title="Actividad" subtitle="Informes por deporte." color="var(--move)" />
      <SectionTabs tabs={SECTION_TABS.actividad} current="/actividad/informes" color="var(--move)" />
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
  const [activities, weight] = await Promise.all([getActivitiesLite(supabase, userId, from, to), getLatestWeight(supabase, userId)]);

  const inP = (i: number) => activities.filter((a) => dayOf(a.startedAt) >= periods[i]!.from && dayOf(a.startedAt) < periods[i]!.to);
  const sum = (list: typeof activities) => sportTotals(list, weight).reduce(
    (o, s) => ({ sessions: o.sessions + s.sessions, hours: o.hours + s.hours, km: o.km + s.km, kcal: o.kcal + s.kcal }),
    { sessions: 0, hours: 0, km: 0, kcal: 0 },
  );
  const cur = sum(inP(periods.length - 1));
  const prev = sum(inP(periods.length - 2));
  const totals = sportTotals(activities, weight);

  const series = (metric: SportMetric, dec: number) =>
    sportSeries(periods, activities, metric, weight).map((s, i) => ({
      name: s.name,
      color: SHADES[s.sport === "_rest" ? 4 : i] ?? SHADES[4]!,
      values: s.values.map((v) => Math.round(v * 10 ** dec) / 10 ** dec),
    }));

  const charts: { metric: SportMetric; title: string; sub: string; unit?: string; dec: number }[] = [
    { metric: "sessions", title: "Sesiones", sub: `por ${wk ? "semana" : "mes"}`, dec: 0 },
    { metric: "hours", title: "Horas", sub: "tiempo en movimiento", unit: "h", dec: 1 },
    { metric: "km", title: "Distancia", sub: "km", unit: "km", dec: 1 },
    { metric: "kcal", title: "Calorías quemadas", sub: "kcal estimadas", unit: "kcal", dec: 0 },
  ];

  const sheets = [
    {
      name: wk ? "Por semana" : "Por mes",
      rows: [
        ["Periodo", "Deporte", "Sesiones", "Horas", "Km", "Kcal estimadas"],
        ...periods.flatMap((p, i) =>
          sportTotals(inP(i), weight).map((s) => [p.title, s.name, s.sessions, Math.round(s.hours * 10) / 10, Math.round(s.km * 10) / 10, Math.round(s.kcal)]),
        ),
      ],
    },
    {
      name: "Por deporte",
      rows: [
        ["Deporte", "Sesiones", "Horas", "Km", "Kcal estimadas"],
        ...totals.map((s) => [s.name, s.sessions, Math.round(s.hours * 10) / 10, Math.round(s.km * 10) / 10, Math.round(s.kcal)]),
      ],
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodToggle base="/actividad/informes" vista={vista} />
        <ExcelButton filename={`pulso-actividad-${vista}-${today}`} sheets={sheets} />
      </div>

      <h2 className={reportH2}>{wk ? "Esta semana" : "Este mes"}</h2>
      <KpiGrid
        week={wk}
        kpis={[
          { v: cur.sessions, p: prev.sessions, l: "sesiones" },
          { v: cur.hours, p: prev.hours, l: "horas", d: 1 },
          { v: cur.km, p: prev.km, l: "km", d: 1 },
          { v: cur.kcal, p: prev.kcal, l: "kcal estimadas" },
        ]}
      />

      <h2 className={reportH2}>Por deporte</h2>
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">
        Kcal estimadas = intensidad típica del deporte (MET) × tu peso ({weight ? `${formatFixed(weight, 1)} kg` : "75 kg si no lo has registrado"}) × horas.
      </p>
      <div className="flex flex-col gap-3">
        {charts.map((c) => (
          <ChartCard key={c.metric} title={c.title} sub={c.sub}>
            <BarChart
              labels={labels}
              titles={titles}
              label={`${c.title} por deporte`}
              unit={c.unit}
              decimals={c.dec}
              series={series(c.metric, c.dec)}
              empty={c.metric === "km" ? "Sin actividades con distancia" : "Aún no hay actividades en estos periodos"}
            />
          </ChartCard>
        ))}
        {totals.length ? (
          <section aria-label="Totales por deporte" className="overflow-x-auto rounded-[18px] border border-line bg-surface">
            <table className="w-full min-w-[360px] text-left text-[15px]">
              <caption className="px-4 pt-3 text-left font-bold">Totales de las últimas 12 {wk ? "semanas" : "meses"}</caption>
              <thead className="text-sm text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 font-semibold">Deporte</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Sesiones</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Horas</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Km</th>
                  <th scope="col" className="px-4 py-2 text-right font-semibold">Kcal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {totals.map((s) => (
                  <tr key={s.sport}>
                    <th scope="row" className="px-4 py-2.5 font-semibold">{s.name}</th>
                    <td className="px-2 py-2.5 text-right tabular-nums">{s.sessions}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{formatFixed(s.hours, 1)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{s.km ? formatFixed(s.km, 1) : "–"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatFixed(s.kcal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}
      </div>
    </>
  );
}
