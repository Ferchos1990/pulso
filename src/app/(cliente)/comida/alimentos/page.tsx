import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { madridToday } from "@/lib/logic/dates";
import { getFoodCatalog } from "../data";
import { FoodLibrary } from "./food-library";

export const metadata: Metadata = { title: "Alimentos" };

/** Base de datos de alimentos (tanda 5): base y propios, con valores por 100 g. */
export default function AlimentosPage() {
  return (
    <>
      <Link
        href="/comida"
        className="-ml-1 inline-flex min-h-11 items-center px-1 font-semibold text-food underline-offset-4 hover:underline"
      >
        ‹ Comida
      </Link>
      <PageHeader title="Alimentos" subtitle="Valores por 100 g. Crea y edita los tuyos." color="var(--food)" />
      <Suspense fallback={<ScreenSkeleton cards={2} />}>
        <Screen />
      </Suspense>
    </>
  );
}

/** Datos + render en `"use cache: private"` (como el resto de pantallas del cliente). */
async function Screen() {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const { supabase, userId } = await requireSessionUser();
  const { foods } = await getFoodCatalog(supabase, userId, madridToday());
  return <FoodLibrary initialFoods={foods} />;
}
