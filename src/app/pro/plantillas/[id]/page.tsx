import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackLink } from "@/app/(cliente)/entrenar/_components/back-link";
import { RoutineEditor } from "@/app/(cliente)/entrenar/_components/routine-editor";
import { getExerciseCatalog } from "@/app/(cliente)/entrenar/data";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { deleteTemplate, saveTemplate } from "../../_lib/actions";
import { getProClients } from "../../_lib/data";
import { getAssignedCounts, getTemplate } from "../../_lib/routines";
import { AssignToClients } from "../_components/assign-to-clients";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Plantilla" };

export default function TemplatePage({ params }: PageProps<"/pro/plantillas/[id]">) {
  return (
    <>
      <BackLink href="/pro/plantillas">Plantillas</BackLink>
      <Suspense fallback={<BlockSkeleton />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await connection();
  const { supabase, userId } = await requireProSession();
  const [template, catalog, clients, assigned] = await Promise.all([
    getTemplate(supabase, userId, id),
    getExerciseCatalog(supabase, userId),
    getProClients(supabase, userId),
    getAssignedCounts(supabase, userId),
  ]);
  if (!template) notFound();
  const already = new Set(assigned.get(template.id) ?? []);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div>
        <PageHeader title={template.name} subtitle="Plantilla" color="var(--gym)" />
        <RoutineEditor
          routine={{ id: template.id, name: template.name, editable: true, assignedBy: null, items: template.items }}
          catalog={catalog}
          defaultRest={90}
          saveAction={saveTemplate}
          deleteAction={deleteTemplate}
          doneHref="/pro/plantillas"
          deleteDescription="Las rutinas que ya asignaste a tus clientes no se borran."
        />
      </div>
      <section aria-labelledby="asignar" className="rounded-[18px] border border-line bg-surface p-4 lg:sticky lg:top-4">
        <h2 id="asignar" className="font-heading text-[22px] font-bold">
          Asignar a clientes
        </h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Cada cliente recibe una copia de la plantilla tal como está guardada. Si la cambias después, las copias no cambian.
        </p>
        <AssignToClients
          templateId={template.id}
          clients={clients.map((c) => ({
            id: c.clientId,
            name: c.name,
            allowed: c.perms.can_assign_training,
            already: already.has(c.clientId),
          }))}
        />
      </section>
    </div>
  );
}
