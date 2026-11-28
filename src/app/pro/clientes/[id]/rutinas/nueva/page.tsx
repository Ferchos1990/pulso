import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoutineEditor } from "@/app/(cliente)/entrenar/_components/routine-editor";
import { getExerciseCatalog } from "@/app/(cliente)/entrenar/data";
import { PageHeader } from "@/components/page-header";
import { deleteClientRoutine, saveClientRoutine } from "../../../../_lib/actions";
import { requireProClient } from "../../../../_lib/data";
import { NotShared, TabLoading } from "../../_components/not-shared";

export const metadata: Metadata = { title: "Nueva rutina para el cliente" };

export default function NewClientRoutinePage({ params }: PageProps<"/pro/clientes/[id]/rutinas/nueva">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const { supabase, userId, client } = await requireProClient(id);
  if (!client.perms.can_assign_training) return <NotShared />;
  const catalog = await getExerciseCatalog(supabase, userId);
  return (
    <>
      <PageHeader title="Nueva rutina" subtitle={`Para ${client.name}`} color="var(--gym)" />
      <RoutineEditor
        routine={null}
        catalog={catalog}
        defaultRest={90}
        saveAction={saveClientRoutine.bind(null, client.clientId)}
        deleteAction={deleteClientRoutine.bind(null, client.clientId)}
        doneHref={`/pro/clientes/${client.clientId}/entrenamiento`}
      />
    </>
  );
}
