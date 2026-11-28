import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { Recorder } from "../_components/recorder";

export const metadata: Metadata = { title: "Grabar actividad" };

export default function GrabarPage({ searchParams }: PageProps<"/actividad/grabar">) {
  return (
    <Suspense
      fallback={
        <p className="text-muted-foreground" role="status">
          Cargando…
        </p>
      }
    >
      <RecorderLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function RecorderLoader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { userId } = await requireUser();
  return <Recorder userId={userId} sport={typeof sp.deporte === "string" ? sp.deporte : null} />;
}
