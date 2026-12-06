"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import { goalShortTitle, type GoalKind } from "@/lib/logic/goals";
import { cn } from "@/lib/utils";
import { panelClass, primaryBtn } from "../../comida/_components/ui";
import { createExampleGoal } from "../actions";
import { EditFreeGoal, EditGoal, GoalDetail, type GoalItem } from "./goal-detail";
import { GoalForm, type BodyNow, type ExerciseOption } from "./goal-form";
import { GoalIcon, GoalRowContent, goalListClass, goalRowClass } from "./goal-row";

type SheetState = { kind: "new" } | { kind: "detail"; id: string } | { kind: "edit"; id: string } | null;

const sectionTitle = "mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase";

/**
 * Lista compacta de las metas de un año («En curso» y «Cumplidas»), detalle en una hoja,
 * «Nueva meta» fija sobre la barra de pestañas y ejemplos de un toque si no hay ninguna.
 */
export function GoalsScreen({
  items,
  editable,
  year,
  newYears,
  exercises,
  bodyNow,
  today,
  openId,
}: {
  items: GoalItem[];
  /** false en años pasados (archivo de solo lectura). */
  editable: boolean;
  year: number;
  /** Años en los que se puede crear una meta. */
  newYears: number[];
  exercises: ExerciseOption[];
  bodyNow: BodyNow;
  today: string;
  /** Meta que se abre al llegar (desde Hoy: /metas?meta=…). */
  openId?: string;
}) {
  const [sheet, setSheet] = useState<SheetState>(() => (openId && items.some((i) => i.goal.id === openId) ? { kind: "detail", id: openId } : null));
  const [notice, setNotice] = useState<string>();
  const [sheetNotice, setSheetNotice] = useState<string>();

  const current = sheet && sheet.kind !== "new" ? items.find((i) => i.goal.id === sheet.id) : undefined;
  const active = items.filter((i) => !i.progress.done);
  const done = items.filter((i) => i.progress.done);

  const open = (s: SheetState) => {
    setNotice(undefined);
    setSheetNotice(undefined);
    setSheet(s);
  };
  const close = () => {
    setSheet(null);
    // Quita ?meta= de la dirección para que no se vuelva a abrir al recargar.
    if (openId && typeof window !== "undefined" && window.location.search.includes("meta=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("meta");
      window.history.replaceState(null, "", url);
    }
  };

  const back = (msg: string) => {
    if (sheet && sheet.kind !== "new") {
      setSheet({ kind: "detail", id: sheet.id });
      setSheetNotice(msg);
    }
  };

  const row = (item: GoalItem) => (
    <li key={item.goal.id}>
      <button type="button" className={goalRowClass} onClick={() => open({ kind: "detail", id: item.goal.id })} aria-haspopup="dialog">
        <GoalRowContent goal={item.goal} progress={item.progress} />
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <FormMessage message={notice} ok />

      {items.length ? (
        <>
          <section aria-labelledby="en-curso">
            <h2 id="en-curso" className={sectionTitle}>
              En curso · {active.length}
            </h2>
            {active.length ? (
              <ul className={goalListClass}>{active.map(row)}</ul>
            ) : (
              <p className={cn(panelClass, "text-muted-foreground")}>¡Has cumplido todas tus metas de {year}!</p>
            )}
          </section>
          {done.length ? (
            <details className="group" open={!active.length}>
              <summary className={cn(sectionTitle, "mb-0 flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden")}>
                <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
                  ›
                </span>
                Cumplidas · {done.length}
              </summary>
              <ul className={cn(goalListClass, "mt-1")}>{done.map(row)}</ul>
            </details>
          ) : null}
        </>
      ) : editable ? (
        <EmptyState year={year} onNotice={setNotice} />
      ) : (
        <p className={cn(panelClass, "text-muted-foreground")}>No hubo metas en {year}.</p>
      )}

      {editable ? (
        // Fija sobre la barra de pestañas (56 px + zona segura del iPhone).
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom))] z-30">
          <div className="mx-auto flex max-w-160 justify-end px-4">
            <button type="button" className={cn(primaryBtn, "pointer-events-auto rounded-full px-5 shadow-lg")} onClick={() => open({ kind: "new" })}>
              <span aria-hidden="true" className="mr-1.5 text-2xl leading-none">
                +
              </span>
              Nueva meta
            </button>
          </div>
        </div>
      ) : null}

      <Sheet
        open={sheet !== null && (sheet.kind === "new" || !!current)}
        onClose={close}
        title={sheet?.kind === "new" ? "Nueva meta" : sheet?.kind === "edit" ? "Cambiar meta" : current ? goalShortTitle(current.goal) : "Meta"}
      >
        {sheet?.kind === "new" ? (
          <GoalForm
            years={newYears}
            exercises={exercises}
            bodyNow={bodyNow}
            today={today}
            onDone={() => {
              setNotice("Meta creada.");
              close();
            }}
          />
        ) : null}
        {sheet?.kind === "detail" && current ? (
          <div className="flex flex-col gap-3">
            <FormMessage message={sheetNotice} ok />
            <GoalDetail
              key={current.goal.id}
              item={current}
              editable={editable}
              today={today}
              onEdit={() => open({ kind: "edit", id: current.goal.id })}
              onNotice={setSheetNotice}
              onDeleted={(msg) => {
                setNotice(msg);
                close();
              }}
            />
          </div>
        ) : null}
        {sheet?.kind === "edit" && current ? (
          <div className="flex flex-col gap-3">
            {current.goal.kind === "free" ? (
              <EditFreeGoal key={current.goal.id} goal={current.goal} onDone={(msg) => back(msg)} />
            ) : (
              <EditGoal key={current.goal.id} goal={current.goal} onDone={(msg) => back(msg)} />
            )}
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center font-semibold underline-offset-4 hover:underline"
              onClick={() => open({ kind: "detail", id: current.goal.id })}
            >
              ‹ Volver
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );

}

const EXAMPLES: { id: "lose2kg" | "run100" | "train3"; kind: GoalKind; title: string; sub: string }[] = [
  { id: "lose2kg", kind: "body", title: "Bajar 2 kg", sub: "Con la media de 7 días de tu peso" },
  { id: "run100", kind: "distance", title: "Correr 100 km este año", sub: "Suma tus actividades de correr" },
  { id: "train3", kind: "frequency", title: "Entrenar 3 veces por semana", sub: "Gimnasio y actividades" },
];

/** Sin metas: mensaje corto y tres ejemplos que se crean con un toque. */
function EmptyState({ year, onNotice }: { year: number; onNotice: (msg: string) => void }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  return (
    <section aria-labelledby="sin-metas" className={panelClass}>
      <h2 id="sin-metas" className="text-lg font-semibold">
        Aún no tienes metas en {year}
      </h2>
      <p className="mt-1 text-[15px] text-muted-foreground">
        Empieza con un ejemplo o crea la tuya con «Nueva meta». Pulso calcula el progreso con lo que ya registras.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {EXAMPLES.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              disabled={pending}
              className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-line px-3 py-2 text-left hover:bg-surface-2 disabled:opacity-60"
              onClick={() => {
                setError(undefined);
                setBusy(e.id);
                start(async () => {
                  const r = await createExampleGoal({ example: e.id, year });
                  setBusy(undefined);
                  if (!r.ok) return setError(r.error);
                  onNotice(`Meta creada: ${e.title}.`);
                });
              }}
            >
              <GoalIcon kind={e.kind} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{e.title}</span>
                <span className="text-sm text-muted-foreground">{e.sub}</span>
              </span>
              <span className="shrink-0 font-semibold text-food">{busy === e.id ? "Creando…" : "+ Crear"}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <FormMessage message={error} />
      </div>
    </section>
  );
}
