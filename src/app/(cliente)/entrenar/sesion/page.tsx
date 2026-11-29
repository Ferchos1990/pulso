import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { requireSessionUser } from "@/lib/auth/session";
import { PRIVATE_SCREEN } from "@/lib/cache";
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

/**
 * Catálogo y ajustes de la sesión en `"use cache: private"` (solo en la memoria del navegador del
 * usuario): Entrenar precarga esta pantalla y «Empezar» la abre al instante. Desde ahí la sesión
 * funciona entera en el teléfono (borrador local) hasta pulsar «Terminar».
 */
async function SessionLoader() {
  "use cache: private";
  cacheLife(PRIVATE_SCREEN);
  const { supabase, userId } = await requireSessionUser();
  const [catalog, settings] = await Promise.all([
    getExerciseCatalog(supabase, userId),
    getTrainingSettings(supabase, userId),
  ]);
  return <Session userId={userId} catalog={catalog} bell={settings.bell} defaultRest={settings.restDefault} />;
}
