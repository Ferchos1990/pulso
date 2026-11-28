import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoutineEditor } from "@/app/(cliente)/entrenar/_components/routine-editor";
import { getExerciseCatalog } from "@/app/(cliente)/entrenar/data";
import { PageHeader } from "@/components/page-header";
import { deleteClientRoutine, saveClientRoutine } from "../../../../_lib/actions";
import { requireProClient } from "../../../../_lib/data";
import { getClientRoutine } from "../../../../_lib/routines";
import { NotShared, TabLoading } from "../../_components/not-shared";

export const metadata: Metadata = { title: "Rutina del cliente" };

export default function ClientRoutinePage({ params }: PageProps<"/pro/clientes/[id]/rutinas/[routineId]">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string; routineId: string }> }) {
  const { id, routineId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(routineId)) notFound();
  await connection();
  const { supabase, userId, client } = await requireProClient(id);
  if (!client.perms.can_assign_training) return <NotShared />;
  const [routine, catalog] = await Promise.all([
    getClientRoutine(supabase, userId, client.clientId, routineId),
    getExerciseCatalog(supabase, userId),
  ]);
  // Solo se editan las rutinas que creó este profesional.
  if (!routine || !routine.mine) notFound();
  return (
    <>
      <PageHeader title="Editar rutina" subtitle={`De ${client.name}`} color="var(--gym)" />
      <RoutineEditor
        routine={{ id: routine.id, name: routine.name, editable: true, assignedBy: null, items: routine.items }}
        catalog={catalog}
        defaultRest={90}
        saveAction={saveClientRoutine.bind(null, client.clientId)}
        deleteAction={deleteClientRoutine.bind(null, client.clientId)}
        doneHref={`/pro/clientes/${client.clientId}/entrenamiento`}
        deleteDescription="El cliente dejará de verla. Sus entrenos ya hechos no se tocan."
      />
    </>
  );
}
