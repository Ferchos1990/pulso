import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { RouteThumb } from "@/app/(cliente)/actividad/_components/route-thumb";
import { getActivities } from "@/app/(cliente)/actividad/data";
import { getActivitiesLite } from "@/app/(cliente)/hoy/data";
import { BarChart } from "@/components/charts";
import { formatKm, paceText, sportOf } from "@/lib/logic/activity";
import { formatDayShort, madridToday } from "@/lib/logic/dates";
import { lastPeriods } from "@/lib/logic/periods";
import { periodActivityStats, sportBreakdown } from "@/lib/logic/reports";
import { formatDuration, formatFixed } from "@/lib/logic/training";
import { logAccess, requireProClient } from "../../../_lib/data";
import { AccessError, NotShared, TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Actividad del cliente" };

const h2 = "mt-6 mb-3 font-heading text-2xl font-bold";
const panel = "rounded-[18px] border border-line bg-surface p-4";

export default function ActivityTab({ params }: PageProps<"/pro/clientes/[id]/actividad">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const { supabase, client } = await requireProClient(id);
  if (!client.perms.share_activity) return <NotShared />;
  if (!(await logAccess(supabase, client.clientId, "activity"))) return <AccessError />;

  const today = madridToday();
  const periods = lastPeriods("week", 12, today);
  const [lite, { items, total }] = await Promise.all([
    getActivitiesLite(supabase, client.clientId, periods[0]!.from, periods[periods.length - 1]!.to),
    getActivities(supabase, client.clientId, 30),
  ]);
  const st = periodActivityStats(periods, [], lite);
  const labels = periods.map((p) => p.label);
  const sports = sportBreakdown(lite);

  return (
    <div className="flex flex-col">
      <h2 className="mb-3 font-heading text-2xl font-bold">Últimas 12 semanas</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        <section aria-label="Actividades por semana" className={panel}>
          <b className="text-lg">Actividades por semana</b>
          <BarChart
            labels={labels}
            label="Actividades por semana"
            empty="Sin actividades en estas semanas"
            series={[{ name: "Actividades", color: "var(--move)", values: st.map((x) => x.other) }]}
          />
        </section>
        <section aria-label="Distancia por semana" className={panel}>
          <b className="text-lg">Distancia</b> <span className="text-sm text-muted-foreground">km</span>
          <BarChart
            labels={labels}
            label="Kilómetros por semana"
            unit="km"
            decimals={1}
            empty="Sin actividades con distancia"
            series={[{ name: "km", color: "var(--move)", values: st.map((x) => x.km) }]}
          />
        </section>
      </div>
      {sports.length ? (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
          {sports.map((s) => (
            <li key={s.sport} className="flex min-h-14 flex-col justify-center px-4 py-2.5">
              <span className="font-semibold">{sportOf(s.sport).name}</span>
              <span className="text-sm text-muted-foreground">
                {s.sessions} {s.sessions === 1 ? "sesión" : "sesiones"} · {formatFixed(s.minutes / 60, 1)} h
                {s.km ? ` · ${formatFixed(s.km, 1)} km` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <h2 className={h2}>
        Historial{" "}
        <span className="text-base font-semibold text-muted-foreground">
          · {total} {total === 1 ? "actividad" : "actividades"}
        </span>
      </h2>
      {items.length ? (
        <ul className="grid gap-2.5 md:grid-cols-2">
          {items.map((a) => {
            const [pv, pu] = paceText(a.sport, a.distanceM, a.durationSeconds);
            return (
              <li key={a.id} className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-3">
                <RouteThumb points={a.track} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{sportOf(a.sport).name}</span>
                  <span className="text-sm text-muted-foreground">{formatDayShort(a.startedAt)}</span>
                  <span className="text-xl font-semibold tabular-nums">
                    {a.distanceM ? `${formatKm(a.distanceM)} km · ` : ""}
                    {formatDuration(a.durationSeconds)}
                    {pu && pv !== "–" ? (
                      <>
                        {" "}
                        · {pv} <span className="text-sm">{pu}</span>
                      </>
                    ) : null}
                  </span>
                  {a.notes ? <span className="text-sm break-words">{a.notes}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={`${panel} text-muted-foreground`}>Aún no ha registrado actividades.</p>
      )}
      {total > items.length ? (
        <p className="mt-2 text-sm text-muted-foreground">Se muestran las 30 más recientes.</p>
      ) : null}
    </div>
  );
}
