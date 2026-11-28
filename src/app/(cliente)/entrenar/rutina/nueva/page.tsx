import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { BackLink } from "../../_components/back-link";
import { Loading } from "../../_components/loading";
import { RoutineEditor } from "../../_components/routine-editor";
import { getExerciseCatalog, getTrainingSettings } from "../../data";

export const metadata: Metadata = { title: "Nueva rutina" };

export default function NuevaRutinaPage() {
  return (
    <>
      <BackLink href="/entrenar">Entrenar</BackLink>
      <PageHeader title="Nueva rutina" color="var(--gym)" />
      <Suspense fallback={<Loading />}>
        <Editor />
      </Suspense>
    </>
  );
}

async function Editor() {
  const { supabase, userId } = await requireUser();
  const [catalog, settings] = await Promise.all([
    getExerciseCatalog(supabase, userId),
    getTrainingSettings(supabase, userId),
  ]);
  return <RoutineEditor routine={null} catalog={catalog} defaultRest={settings.restDefault} />;
}
