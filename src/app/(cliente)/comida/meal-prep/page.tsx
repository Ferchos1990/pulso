import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { addDays, isDayKey, madridToday, startOfWeekKey } from "@/lib/logic/dates";
import { getBatches, getBatchUsage, getSlots } from "@/lib/meal-prep-server";
import { getFoodCatalog, getNutritionContext } from "../data";
import { MealPrepBoard } from "./_components/meal-prep-board";

export const metadata: Metadata = { title: "Meal prep" };

/** Meal prep semanal (tanda 7): plan de la semana por tomas y lotes cocinados. */
export default function MealPrepPage({ searchParams }: PageProps<"/comida/meal-prep">) {
  return (
    <>
      <Link
        href="/comida"
        className="-ml-1 inline-flex min-h-11 items-center px-1 font-semibold text-food underline-offset-4 hover:underline"
      >
        ‹ Comida
      </Link>
      <PageHeader title="Meal prep" subtitle="Planifica la semana con lo que cocinas por adelantado." color="var(--food)" />
      <Suspense fallback={<ScreenSkeleton cards={3} />}>
        <Params searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Params({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <Screen rawWeek={typeof sp.semana === "string" ? sp.semana : ""} />;
}

/** Datos + render en `"use cache: private"`; guardar (revalidatePath) la invalida. */
async function Screen({ rawWeek }: { rawWeek: string }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const { supabase, userId } = await requireSessionUser();
  const today = madridToday();
  const monday = startOfWeekKey(isDayKey(rawWeek) ? rawWeek : today);
  const [slots, batches, usage, ctx, catalog] = await Promise.all([
    getSlots(supabase, userId, monday, addDays(monday, 7)),
    getBatches(supabase, userId, userId),
    getBatchUsage(supabase, userId),
    getNutritionContext(supabase, userId),
    getFoodCatalog(supabase, userId, today),
  ]);
  return (
    <MealPrepBoard
      clientId={null}
      monday={monday}
      today={today}
      slots={slots}
      batches={batches}
      usage={usage}
      goals={ctx.goals}
      foods={catalog.foods}
      basePath="/comida/meal-prep"
    />
  );
}
