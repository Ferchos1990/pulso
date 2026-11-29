import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackLink } from "@/app/(cliente)/entrenar/_components/back-link";
import { RoutineEditor } from "@/app/(cliente)/entrenar/_components/routine-editor";
import { getExerciseCatalog } from "@/app/(cliente)/entrenar/data";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { deleteTemplate, saveTemplate } from "../../_lib/actions";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Nueva plantilla" };

export default function NewTemplatePage() {
  return (
    <>
      <BackLink href="/pro/plantillas">Plantillas</BackLink>
      <PageHeader title="Nueva plantilla" color="var(--gym)" />
      <Suspense fallback={<BlockSkeleton />}>
        <Editor />
      </Suspense>
    </>
  );
}

async function Editor() {
  await connection();
  const { supabase, userId } = await requireProSession();
  const catalog = await getExerciseCatalog(supabase, userId);
  return (
    <RoutineEditor
      routine={null}
      catalog={catalog}
      defaultRest={90}
      saveAction={saveTemplate}
      deleteAction={deleteTemplate}
      doneHref="/pro/plantillas"
    />
  );
}
