import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { madridToday } from "@/lib/logic/dates";
import { BodyScreen } from "./_components/body-screen";
import type { BodyFormMode } from "./_components/body-form";
import { getBodyEntries, getCheckinSettings } from "./data";

export const metadata: Metadata = { title: "Cuerpo" };

const OPEN: Record<string, BodyFormMode> = { peso: "weight", medidas: "measures", todo: "all" };

export default function CuerpoPage({ searchParams }: PageProps<"/cuerpo">) {
  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Peso, medidas y pliegues." color="var(--body)" />
      <Suspense
        fallback={
          <p className="text-muted-foreground" role="status">
            Cargando…
          </p>
        }
      >
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  await connection();
  const today = madridToday();
  const { supabase, userId } = await requireUser();
  const [entries, checkin] = await Promise.all([getBodyEntries(supabase, userId), getCheckinSettings(supabase, userId)]);
  const open = typeof sp.registrar === "string" ? (OPEN[sp.registrar] ?? null) : null;
  return <BodyScreen entries={entries} checkin={checkin} today={today} openForm={open} />;
}
