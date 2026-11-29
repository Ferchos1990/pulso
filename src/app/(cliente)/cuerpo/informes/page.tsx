import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { SECTION_TABS, SectionTabs } from "@/components/section-tabs";
import { ScreenSkeleton } from "@/components/skeleton";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
import { madridToday } from "@/lib/logic/dates";
import { BodyScreen } from "../_components/body-screen";
import { getBodyEntries } from "../data";

export const metadata: Metadata = { title: "Informes de cuerpo" };

export default function CuerpoInformesPage() {
  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Evolución de peso, medidas y pliegues." color="var(--body)" />
      <SectionTabs tabs={SECTION_TABS.cuerpo} current="/cuerpo/informes" color="var(--body)" />
      <Suspense fallback={<ScreenSkeleton cards={2} />}>
        <Screen />
      </Suspense>
    </>
  );
}

/** Datos + render en `"use cache: private"` (como el resto de pestañas). */
async function Screen() {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const today = madridToday();
  const { supabase, userId } = await requireSessionUser();
  const entries = await getBodyEntries(supabase, userId);
  return <BodyScreen entries={entries} checkin={{ weight: "off", measures: "off" }} today={today} openForm={null} view="informes" />;
}
