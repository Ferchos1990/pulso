import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { formatKm, paceText, sportOf } from "@/lib/logic/activity";
import { formatDayShort, isDayKey, madridToday } from "@/lib/logic/dates";
import { formatDuration } from "@/lib/logic/training";
import { ActivityHome } from "./_components/activity-home";
import { RouteThumb } from "./_components/route-thumb";
import { panelClass } from "./_components/ui";
import { getActivities } from "./data";

export const metadata: Metadata = { title: "Actividad" };

const PAGE = 30;

export default function ActividadPage({ searchParams }: PageProps<"/actividad">) {
  return (
    <>
      <PageHeader title="Actividad" subtitle="GPS para correr, remar, pedalear…" color="var(--move)" />
      <Suspense
        fallback={
          <p className="text-muted-foreground" role="status">
            Cargando…
          </p>
        }
      >
        <Home searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  await connection();
  const today = madridToday();
  const requested = Number(typeof sp.ver === "string" ? sp.ver : PAGE);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(PAGE, Math.round(requested)), 1000) : PAGE;
  const reg = typeof sp.registrar === "string" && isDayKey(sp.registrar) && sp.registrar <= today ? sp.registrar : null;
  const { supabase, userId } = await requireUser();
  const { items, total } = await getActivities(supabase, userId, limit);

  return (
    <>
      <ActivityHome userId={userId} registerDate={reg} />

      <h2 className="mt-8 mb-3 font-heading text-2xl font-bold">
        Historial{" "}
        <span className="text-base font-semibold text-muted-foreground">
          · {total} {total === 1 ? "actividad" : "actividades"}
        </span>
      </h2>
      {items.length === 0 ? (
        <p className={`${panelClass} text-muted-foreground`}>Elige un deporte y pulsa «Empezar con GPS».</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((a) => {
            const [pv, pu] = paceText(a.sport, a.distanceM, a.durationSeconds);
            return (
              <li key={a.id}>
                <Link href={`/actividad/${a.id}`} className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-3 hover:bg-surface-2">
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
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {total > items.length ? (
        <Link
          href={`/actividad?ver=${limit + PAGE}`}
          scroll={false}
          className="mt-3 flex h-12 items-center justify-center rounded-xl border border-line bg-surface font-semibold"
        >
          Ver más
        </Link>
      ) : null}
    </>
  );
}
