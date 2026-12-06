import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { getGoalsWithProgress } from "@/lib/goals-server";
import { madridToday } from "@/lib/logic/dates";
import { GoalCard } from "../_components/goal-card";
import { CopyGoalsForm } from "./copy-form";

export const metadata: Metadata = { title: "Revisión anual" };

export default function RevisionPage({ searchParams }: PageProps<"/metas/revision">) {
  return (
    <>
      <Link href="/metas" className="-ml-1 inline-flex min-h-11 items-center px-1 font-semibold underline-offset-4 hover:underline">
        ‹ Metas
      </Link>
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

/** Revisión de un año: qué metas se cumplieron, hasta dónde se llegó y copiarlas al año siguiente. */
async function Screen({ rawYear }: { rawYear: string }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const today = madridToday();
  const thisYear = Number(today.slice(0, 4));
  const asked = Number(rawYear);
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= thisYear ? asked : thisYear - 1;
  const { supabase, userId } = await requireSessionUser();
  const items = await getGoalsWithProgress(supabase, userId, year, today);
  const done = items.filter((i) => i.progress.done).length;
  const over = year < thisYear;
  const canCopy = year + 1 >= thisYear && year + 1 <= thisYear + 1 && items.length > 0;

  return (
    <>
      <PageHeader
        title={`Revisión ${year}`}
        subtitle={over ? "Cómo fue el año y qué metas te llevas al siguiente." : "Cómo va el año hasta hoy."}
      />
      {items.length ? (
        <div className="flex flex-col gap-3">
          <section aria-label="Resumen del año" className="rounded-[18px] border border-line bg-surface p-4">
            <p className="font-heading text-4xl font-bold tabular-nums">
              {done} de {items.length}
            </p>
            <p className="text-muted-foreground">{items.length === 1 ? "meta cumplida" : "metas cumplidas"}</p>
          </section>
          {items.map(({ goal, progress }) => (
            <GoalCard key={goal.id} goal={goal} progress={progress} />
          ))}
          {canCopy ? (
            <section aria-labelledby="copiar-title" className="mt-3 rounded-[18px] border border-line bg-surface p-4">
              <h2 id="copiar-title" className="font-heading text-2xl font-bold">
                Copiar a {year + 1}
              </h2>
              <p className="mt-1 mb-3 text-sm text-muted-foreground">
                Elige qué metas quieres repetir y ajusta los valores. Las de {year} se quedan archivadas.
              </p>
              <CopyGoalsForm goals={items.map((i) => i.goal)} fromYear={year} />
            </section>
          ) : null}
        </div>
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-muted-foreground">
          No hubo metas en {year}.{" "}
          <Link href="/metas" className="font-semibold text-ink underline underline-offset-4">
            Crea las de {thisYear}
          </Link>
        </p>
      )}
    </>
  );
}
