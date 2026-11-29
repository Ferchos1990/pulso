import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { SECTION_TABS, SectionTabs } from "@/components/section-tabs";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { formatDayShort, isDayKey, madridToday, startOfWeekKey } from "@/lib/logic/dates";
import { dayOf } from "@/lib/logic/periods";
import { formatDuration, formatFixed } from "@/lib/logic/training";
import { Loading } from "./_components/loading";
import { TrainingHome } from "./_components/training-home";
import { panelClass } from "./_components/ui";
import { getDeloadWeeks, getHistory, getLastSets, getRoutines } from "./data";

export const metadata: Metadata = { title: "Entrenar" };

const PAGE = 30;

export default function EntrenarPage({ searchParams }: PageProps<"/entrenar">) {
  return (
    <>
      <PageHeader title="Entrenar" subtitle="Rutinas y sesiones de gimnasio." color="var(--gym)" />
      <SectionTabs tabs={SECTION_TABS.entrenar} current="/entrenar" color="var(--gym)" />
      <Suspense fallback={<Loading />}>
        <Home searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <HomeScreen sp={{ ...sp }} />;
}

/**
 * Pantalla completa (datos + render) en `"use cache: private"`: vive solo en la memoria del
 * navegador de este usuario (5 min), así la pestaña se precarga y volver a ella es inmediato.
 * Guardar cualquier cambio (server actions con revalidatePath) invalida esta caché.
 */
async function HomeScreen({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const requested = Number(typeof sp.ver === "string" ? sp.ver : PAGE);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(PAGE, Math.round(requested)), 1000) : PAGE;
  const { supabase, userId } = await requireSessionUser();
  // Desde el calendario de Hoy: /entrenar?pasado=2026-11-20 abre «Registrar entreno pasado».
  // («Hoy» se calcula después de leer la sesión: la página ya es dinámica.)
  const pastDate = typeof sp.pasado === "string" && isDayKey(sp.pasado) && sp.pasado <= madridToday() ? sp.pasado : null;
  const [routines, history, deloadWeeks] = await Promise.all([
    getRoutines(supabase, userId),
    getHistory(supabase, userId, limit),
    getDeloadWeeks(supabase, userId),
  ]);
  // «Anterior» de los ejercicios de las rutinas viene con la página: así la sesión lo tiene
  // también sin conexión (la copia de Entrenar que se guarda en el teléfono, tanda 4).
  const lastSets = await getLastSets(supabase, userId, [...new Set(routines.flatMap((r) => r.items.map((i) => i.exerciseId)))]);
  const deload = new Set(deloadWeeks);

  return (
    <>
      <TrainingHome userId={userId} routines={routines} pastDate={pastDate} deloadWeeks={deloadWeeks} lastSets={lastSets} />

      <h2 className="mt-8 mb-3 font-heading text-2xl font-bold">
        Historial{" "}
        <span className="text-base font-semibold text-muted-foreground">
          · {history.total} {history.total === 1 ? "entreno" : "entrenos"}
        </span>
      </h2>
      {history.items.length === 0 ? (
        <p className={`${panelClass} text-muted-foreground`}>Empieza una rutina y guarda tu primer entreno.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
          {history.items.map((w) => (
            <li key={w.id}>
              <Link
                href={`/entrenar/historial/${w.id}`}
                className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-surface-2"
              >
                <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-gym" />
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{w.name}</span>
                    {deload.has(startOfWeekKey(dayOf(w.startedAt))) ? (
                      <span className="shrink-0 rounded-full bg-gym/12 px-2 py-0.5 text-xs font-semibold text-gym">Descarga</span>
                    ) : null}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {formatDayShort(w.startedAt)} · {formatDuration(w.durationSeconds)} · {w.exerciseCount}{" "}
                    {w.exerciseCount === 1 ? "ejercicio" : "ejercicios"} · {formatFixed(w.volume)} kg
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {history.total > history.items.length ? (
        <Link
          href={`/entrenar?ver=${limit + PAGE}`}
          scroll={false}
          className="mt-3 flex h-12 items-center justify-center rounded-xl border border-line bg-surface font-semibold"
        >
          Ver más
        </Link>
      ) : null}
    </>
  );
}
