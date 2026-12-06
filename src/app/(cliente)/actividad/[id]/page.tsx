import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form/form-message";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import {
  activityKcal,
  formatKm,
  paceText,
  sportOf,
} from "@/lib/logic/activity";
import { formatDayLong } from "@/lib/logic/dates";
import { formatDuration, formatFixed } from "@/lib/logic/training";
import { BackLink } from "../../entrenar/_components/back-link";
import { ActivityActions } from "../_components/activity-actions";
import { RouteMap } from "../_components/route-map";
import { Stat } from "../_components/stat";
import { getActivity, getLatestWeight } from "../data";
import { ScreenSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Actividad" };

export default function ActividadDetallePage({
  params,
  searchParams,
}: PageProps<"/actividad/[id]">) {
  return (
    <>
      <BackLink href="/actividad" color="var(--move)">
        Actividad
      </BackLink>
      <Suspense fallback={<ScreenSkeleton cards={1} />}>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const [a, weight] = await Promise.all([
    getActivity(supabase, userId, id),
    getLatestWeight(supabase, userId),
  ]);
  if (!a) notFound();
  const [pv, pu] = paceText(a.sport, a.distanceM, a.durationSeconds);
  const sport = sportOf(a.sport);

  return (
    <>
      <PageHeader
        title={sport.name}
        subtitle={formatDayLong(a.startedAt)}
        color="var(--move)"
      />
      {sp.nueva ? (
        <div className="mb-4">
          <FormMessage ok message="Actividad guardada." />
        </div>
      ) : null}
      {a.track.length > 1 ? <RouteMap points={a.track} /> : null}
      <dl className="mt-3 grid grid-cols-3 gap-2">
        <Stat value={a.distanceM ? formatKm(a.distanceM) : "–"} label="km" />
        <Stat value={formatDuration(a.durationSeconds)} label="tiempo" />
        <Stat value={pv} label={pu || "ritmo"} />
      </dl>
      {a.elevationGainM != null || a.source === "file" ? (
        <p className="mt-3 text-[15px] text-muted-foreground">
          {a.elevationGainM != null ? (
            <>
              Desnivel positivo: <b className="text-ink tabular-nums">{formatFixed(a.elevationGainM)} m</b>
              {a.source === "file" ? " · " : ""}
            </>
          ) : null}
          {a.source === "file" ? "Importada de un archivo" : ""}
        </p>
      ) : null}
      <p className="mt-3 mb-5 text-[15px] text-muted-foreground">
        ~{formatFixed(activityKcal(a.sport, a.durationSeconds, weight))} kcal
        estimadas
        {weight ? "" : " (con 75 kg: registra tu peso en Cuerpo para afinar)"}
      </p>
      <ActivityActions activity={a} />
    </>
  );
}
