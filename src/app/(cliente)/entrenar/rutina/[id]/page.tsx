import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { restLabel } from "@/lib/logic/training";
import { BackLink } from "../../_components/back-link";
import { Loading } from "../../_components/loading";
import { RoutineEditor } from "../../_components/routine-editor";
import { panelClass } from "../../_components/ui";
import { getExerciseCatalog, getRoutine, getTrainingSettings } from "../../data";

export const metadata: Metadata = { title: "Rutina" };

export default function RutinaPage({ params }: PageProps<"/entrenar/rutina/[id]">) {
  return (
    <>
      <BackLink href="/entrenar">Entrenar</BackLink>
      <Suspense fallback={<Loading />}>
        <Routine params={params} />
      </Suspense>
    </>
  );
}

async function Routine({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const [routine, catalog, settings] = await Promise.all([
    getRoutine(supabase, userId, id),
    getExerciseCatalog(supabase, userId),
    getTrainingSettings(supabase, userId),
  ]);
  if (!routine) notFound();

  if (!routine.editable) {
    // Rutina asignada por un profesional: se puede usar, pero no cambiar su estructura.
    return (
      <>
        <PageHeader title={routine.name} subtitle={`Asignada por ${routine.assignedBy}`} color="var(--gym)" />
        <p className="mb-4 text-[15px] text-muted-foreground">
          Puedes usar esta rutina y cambiar el descanso de cada ejercicio durante la sesión. Para cambiar su
          estructura, habla con tu profesional.
        </p>
        <ol className="flex flex-col gap-2">
          {routine.items.map((it, i) => (
            <li key={`${it.exerciseId}-${i}`} className={panelClass}>
              {it.superset ? (
                <div className="text-xs font-bold tracking-wide text-gym uppercase">Superserie {it.superset}</div>
              ) : null}
              <b>
                {i + 1}. {it.name}
              </b>
              <div className="text-sm text-muted-foreground">
                {it.sets} series · {it.reps || "–"} reps · {restLabel(it.restSeconds)}
              </div>
              {it.note ? <div className="mt-1 text-sm">{it.note}</div> : null}
              {it.alternative ? (
                <div className="text-sm text-muted-foreground">Alternativa: {it.alternative}</div>
              ) : null}
            </li>
          ))}
        </ol>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Editar rutina" color="var(--gym)" />
      <RoutineEditor routine={routine} catalog={catalog} defaultRest={settings.restDefault} />
    </>
  );
}
