import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { madridToday } from "@/lib/logic/dates";
import { BodyScreen } from "./_components/body-screen";
import type { BodyFormMode } from "./_components/body-form";
import { getBodyEntries, getCheckinSettings } from "./data";
import { ScreenSkeleton } from "@/components/skeleton";
import { SECTION_TABS, SectionTabs } from "@/components/section-tabs";

export const metadata: Metadata = { title: "Cuerpo" };

const OPEN: Record<string, BodyFormMode> = { peso: "weight", medidas: "measures", todo: "all" };

export default function CuerpoPage({ searchParams }: PageProps<"/cuerpo">) {
  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Peso, medidas y pliegues." color="var(--body)" />
      <SectionTabs tabs={SECTION_TABS.cuerpo} current="/cuerpo" color="var(--body)" />
      <Suspense
        fallback={
          <ScreenSkeleton cards={2} />
        }
      >
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <CuerpoScreen sp={{ ...sp }} />;
}

/**
 * Pantalla completa (datos + render) en `"use cache: private"`: vive solo en la memoria del
 * navegador de este usuario (5 min), así la pestaña se precarga y volver a ella es inmediato.
 * Guardar cualquier cambio (server actions con revalidatePath) invalida esta caché.
 */
async function CuerpoScreen({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const today = madridToday();
  const { supabase, userId } = await requireSessionUser();
  const [entries, checkin] = await Promise.all([getBodyEntries(supabase, userId), getCheckinSettings(supabase, userId)]);
  const open = typeof sp.registrar === "string" ? (OPEN[sp.registrar] ?? null) : null;
  return <BodyScreen entries={entries} checkin={checkin} today={today} openForm={open} view="registro" />;
}
