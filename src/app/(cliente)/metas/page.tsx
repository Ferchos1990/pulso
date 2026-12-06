import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { getGoalsWithProgress, getGoalYears } from "@/lib/goals-server";
import { madridToday } from "@/lib/logic/dates";
import { cn } from "@/lib/utils";
import { getExerciseCatalog } from "../entrenar/data";
import { GoalsScreen } from "./_components/goals-screen";

export const metadata: Metadata = { title: "Metas" };

export default function MetasPage({ searchParams }: PageProps<"/metas">) {
  return (
    <>
      <Link href="/hoy" className="-ml-1 inline-flex min-h-11 items-center px-1 font-semibold underline-offset-4 hover:underline">
        ‹ Hoy
      </Link>
      <PageHeader title="Metas" subtitle="Tus metas del año y cómo vas." />
      <Suspense fallback={<ScreenSkeleton cards={3} />}>
        <Params searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Params({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <Screen rawYear={typeof sp.anio === "string" ? sp.anio : ""} />;
}

/** Datos + render en `"use cache: private"`; guardar una meta (revalidatePath) la invalida. */
async function Screen({ rawYear }: { rawYear: string }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const today = madridToday();
  const thisYear = Number(today.slice(0, 4));
  const { supabase, userId } = await requireSessionUser();
  const years = await getGoalYears(supabase, userId);
  const asked = Number(rawYear);
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= thisYear + 1 ? asked : thisYear;
  const editable = year >= thisYear;
  const [items, catalog] = await Promise.all([
    getGoalsWithProgress(supabase, userId, year, today),
    editable ? getExerciseCatalog(supabase, userId) : Promise.resolve([]),
  ]);
  const tabs = [...new Set([thisYear, ...years])].sort((a, b) => b - a);
  const prev = thisYear - 1;
  const january = today.slice(5, 7) === "01";
  const done = items.filter((i) => i.progress.done).length;

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Año" className="flex flex-wrap gap-1.5">
        {tabs.map((y) => (
          <Link
            key={y}
            href={y === thisYear ? "/metas" : `/metas?anio=${y}`}
            aria-current={y === year ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3.5 text-[15px] font-semibold",
              y === year ? "border-ink bg-ink text-surface" : "border-line hover:bg-surface-2",
            )}
          >
            {y}
            {y < thisYear ? " · archivo" : ""}
          </Link>
        ))}
      </nav>

      {january && years.includes(prev) && year === thisYear ? (
        <Link href={`/metas/revision?anio=${prev}`} className="rounded-[18px] border border-food/40 bg-food/10 p-4 hover:bg-food/15">
          <b>Revisa tus metas de {prev}</b>
          <br />
          <span className="text-sm text-muted-foreground">Mira cuáles cumpliste y cópialas a {thisYear} ajustando los valores.</span>
        </Link>
      ) : null}

      {!editable ? (
        <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted-foreground">
          Metas de {year} archivadas: solo se pueden consultar.{" "}
          <Link href={`/metas/revision?anio=${year}`} className="font-semibold text-ink underline underline-offset-4">
            Ver la revisión de {year}
          </Link>
        </p>
      ) : items.length ? (
        <p className="text-sm text-muted-foreground">
          {done} de {items.length} {items.length === 1 ? "meta cumplida" : "metas cumplidas"} · el progreso se calcula con lo que ya registras.
        </p>
      ) : null}

      <GoalsScreen
        items={items}
        editable={editable}
        newYears={year > thisYear ? [year] : today.slice(5, 7) === "12" ? [thisYear, thisYear + 1] : [thisYear]}
        exercises={catalog.map((e) => ({ id: e.id, name: e.name }))}
      />

      <div className="mt-2 flex flex-col gap-2">
        <Link
          href={`/metas/revision?anio=${year === thisYear ? (years.includes(prev) ? prev : thisYear) : year}`}
          className="inline-flex h-12 items-center justify-center rounded-xl border border-line font-semibold hover:bg-surface-2"
        >
          Revisión anual
        </Link>
        <Link href="/ajustes#metas" className="inline-flex min-h-11 items-center justify-center text-sm font-semibold underline-offset-4 hover:underline">
          Avisos al cumplir una meta (Ajustes)
        </Link>
      </div>
    </div>
  );
}
