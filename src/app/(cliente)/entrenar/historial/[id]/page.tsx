import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormMessage } from "@/components/form/form-message";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { formatDayLong } from "@/lib/logic/dates";
import { formatDuration, formatFixed, formatSet, volume } from "@/lib/logic/training";
import { BackLink } from "../../_components/back-link";
import { Loading } from "../../_components/loading";
import { WorkoutActions } from "../../_components/workout-actions";
import { getTrainingSettings, getWorkout } from "../../data";

export const metadata: Metadata = { title: "Entreno" };

export default function EntrenoPage({ params, searchParams }: PageProps<"/entrenar/historial/[id]">) {
  return (
    <>
      <BackLink href="/entrenar">Entrenar</BackLink>
      <Suspense fallback={<Loading />}>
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
  const settings = await getTrainingSettings(supabase, userId);
  const w = await getWorkout(supabase, userId, id, settings.restDefault);
  if (!w) notFound();

  const allSets = w.exercises.flatMap((e) => e.sets);
  return (
    <>
      <PageHeader title={w.name} subtitle={formatDayLong(w.startedAt)} color="var(--gym)" />
      {sp.guardado ? (
        <div className="mb-4">
          <FormMessage ok message="Entreno guardado." />
        </div>
      ) : null}
      <div className="grid grid-cols-3 gap-2">
        <Stat value={formatDuration(w.durationSeconds)} label="duración" />
        <Stat value={formatFixed(volume(allSets))} label="kg movidos" />
        <Stat value={String(allSets.length)} label="series" />
      </div>
      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
        {w.exercises.map((e, i) => (
          <li key={i} className="px-4 py-3">
            <div className="font-semibold">{e.name}</div>
            <div className="num mt-0.5 text-[17px] text-muted-foreground">
              {e.sets.map(formatSet).join("  ·  ")}
            </div>
          </li>
        ))}
      </ul>
      <WorkoutActions userId={userId} workout={w} />
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-surface px-3 py-2.5">
      <b className="num block text-[26px] leading-tight">{value}</b>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}
