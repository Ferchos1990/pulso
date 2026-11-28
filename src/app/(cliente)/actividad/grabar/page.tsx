import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { Recorder } from "../_components/recorder";

export const metadata: Metadata = { title: "Grabar actividad" };

export default function GrabarPage() {
  return (
    <Suspense
      fallback={
        <p className="text-muted-foreground" role="status">
          Cargando…
        </p>
      }
    >
      <RecorderLoader />
    </Suspense>
  );
}

async function RecorderLoader() {
  const { userId } = await requireUser();
  return <Recorder userId={userId} />;
}
