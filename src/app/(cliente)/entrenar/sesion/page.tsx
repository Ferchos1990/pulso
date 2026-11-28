import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { Loading } from "../_components/loading";
import { Session } from "../_components/session";
import { getExerciseCatalog, getTrainingSettings } from "../data";

export const metadata: Metadata = { title: "Sesión de entreno" };

export default function SesionPage() {
  return (
    <>
      <h1 className="sr-only">Sesión de entreno</h1>
      <Suspense fallback={<Loading />}>
        <SessionLoader />
      </Suspense>
    </>
  );
}

async function SessionLoader() {
  const { supabase, userId } = await requireUser();
  const [catalog, settings] = await Promise.all([
    getExerciseCatalog(supabase, userId),
    getTrainingSettings(supabase, userId),
  ]);
  return <Session userId={userId} catalog={catalog} bell={settings.bell} defaultRest={settings.restDefault} />;
}
