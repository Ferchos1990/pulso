import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { BlockSkeleton, ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser, requireUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { getGoalsWithProgress, getGoalYears } from "@/lib/goals-server";
import { madridToday } from "@/lib/logic/dates";
import { bodyCurrent, goalsSummary, goalsSummaryText } from "@/lib/logic/goals";
import { getBodyEntries } from "../cuerpo/data";
import { getExerciseCatalog } from "../entrenar/data";
import { GoalPush } from "./_components/goal-push";
import { GoalsScreen } from "./_components/goals-screen";

export const metadata: Metadata = { title: "Metas" };

export default function MetasPage({ searchParams }: PageProps<"/metas">) {
  return (
    <>
      <PageHeader title="Metas" subtitle="Tus metas del año y cómo vas." color="var(--caution)" />
      <Suspense fallback={<ScreenSkeleton cards={3} />}>
        <Params searchParams={searchParams} />
      </Suspense>
      {/* Avisos: discretos, al final de la pantalla. */}
      <details id="avisos" className="group mt-3 mb-10 border-t border-line pt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
          Avisos al cumplir una meta
          <span aria-hidden className="transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <div className="pt-2 pb-4">
          <Suspense fallback={<BlockSkeleton />}>
            <GoalPushLoader />
          </Suspense>
        </div>
      </details>
    </>
  );
}

async function Params({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <Screen rawYear={typeof sp.anio === "string" ? sp.anio : ""} openId={typeof sp.meta === "string" ? sp.meta : ""} />;
}

const arrow = "flex size-11 items-center justify-center rounded-full border border-line bg-surface text-2xl hover:bg-surface-2";

/** Datos + render en `"use cache: private"`; guardar una meta (revalidatePath) la invalida. */
async function Screen({ rawYear, openId }: { rawYear: string; openId: string }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const today = madridToday();
  const thisYear = Number(today.slice(0, 4));
  const december = today.slice(5, 7) === "12";
  const { supabase, userId } = await requireSessionUser();
  const years = await getGoalYears(supabase, userId);
  const asked = Number(rawYear);
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= thisYear + 1 ? asked : thisYear;
  const editable = year >= thisYear;
  const [items, catalog, body] = await Promise.all([
    getGoalsWithProgress(supabase, userId, year, today, { series: true }),
    editable ? getExerciseCatalog(supabase, userId) : Promise.resolve([]),
    editable ? getBodyEntries(supabase, userId) : Promise.resolve([]),
  ]);
  // Valor actual de cada medida para «bajar 2 kg» (peso: media de 7 días).
  const bodyNow = {
    weight: bodyCurrent("weight", body, today),
    waist: bodyCurrent("waist", body, today),
    sum: bodyCurrent("sum", body, today),
  };
  // Años a los que se puede ir con las flechas: este, los que tienen metas (archivo) y, en
  // diciembre, el siguiente.
  const nav = [...new Set([thisYear, ...years, ...(december ? [thisYear + 1] : []), year])]
    .filter((y) => y <= thisYear + 1)
    .sort((a, b) => a - b);
  const prevYear = [...nav].reverse().find((y) => y < year);
  const nextYear = nav.find((y) => y > year);
  const href = (y: number) => (y === thisYear ? "/metas" : `/metas?anio=${y}`);
  const prev = thisYear - 1;
  const january = today.slice(5, 7) === "01";
  const summary = goalsSummary(items);
  const pct = Math.round(summary.fraction * 100);
  const reviewYear = year === thisYear ? (years.includes(prev) ? prev : thisYear) : Math.min(year, thisYear);

  return (
    <div className="flex flex-col gap-4">
      <section aria-label={`Resumen de ${year}`} className="rounded-[18px] border border-line bg-surface p-4">
        <nav aria-label="Cambiar de año" className="flex items-center justify-between gap-2">
          {prevYear != null ? (
            <Link href={href(prevYear)} scroll={false} aria-label={`Año anterior (${prevYear})`} className={arrow}>
              ‹
            </Link>
          ) : (
            <span aria-hidden className="flex size-11 items-center justify-center text-2xl opacity-30">
              ‹
            </span>
          )}
          <div className="text-center">
            <p className="font-heading text-3xl leading-none font-bold tabular-nums">
              {year}
            </p>
            {!editable ? <p className="mt-0.5 text-sm text-muted-foreground">Archivo · solo consulta</p> : null}
          </div>
          {nextYear != null ? (
            <Link href={href(nextYear)} scroll={false} aria-label={`Año siguiente (${nextYear})`} className={arrow}>
              ›
            </Link>
          ) : (
            <span aria-hidden className="flex size-11 items-center justify-center text-2xl opacity-30">
              ›
            </span>
          )}
        </nav>
        {items.length ? (
          <>
            <p className="mt-3 text-[15px] font-semibold">{goalsSummaryText(summary)}</p>
            <div
              role="meter"
              aria-label={`Progreso medio de tus metas de ${year}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-valuetext={`${pct} % de media`}
              className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2"
            >
              <i className="block h-full rounded-full bg-food" style={{ width: `${pct}%` }} />
            </div>
          </>
        ) : null}
      </section>

      {january && years.includes(prev) && year === thisYear ? (
        <Link href={`/metas/revision?anio=${prev}`} className="rounded-[18px] border border-food/40 bg-food/10 p-4 hover:bg-food/15">
          <b>Revisa tus metas de {prev}</b>
          <br />
          <span className="text-sm text-muted-foreground">Mira cuáles cumpliste y cópialas a {thisYear} ajustando los valores.</span>
        </Link>
      ) : null}

      <GoalsScreen
        items={items}
        editable={editable}
        year={year}
        newYears={year > thisYear ? [year] : december ? [thisYear, thisYear + 1] : [thisYear]}
        exercises={catalog.map((e) => ({ id: e.id, name: e.name }))}
        bodyNow={bodyNow}
        today={today}
        openId={openId || undefined}
      />

      <Link
        href={`/metas/revision?anio=${reviewYear}`}
        className="mt-2 flex min-h-11 items-center justify-between border-t border-line pt-2 text-[15px] font-semibold text-muted-foreground hover:text-ink"
      >
        Revisión anual de {reviewYear}
        <span aria-hidden>›</span>
      </Link>
    </div>
  );
}

/** Interruptor de las notificaciones al cumplir una meta (antes en Ajustes). */
async function GoalPushLoader() {
  const { supabase, userId } = await requireUser();
  const { data } = await supabase.from("user_settings").select("goal_push").eq("user_id", userId).maybeSingle();
  return <GoalPush serverOn={!!data?.goal_push} />;
}
