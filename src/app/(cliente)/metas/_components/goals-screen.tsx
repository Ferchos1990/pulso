"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import type { Goal, GoalProgress } from "@/lib/logic/goals";
import { goalTitle, goalUnit } from "@/lib/logic/goals";
import { parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { NumField, numText } from "../../comida/_components/fields";
import { dangerBtn, ghostBtn, primaryBtn } from "../../comida/_components/ui";
import { deleteGoal, updateGoalTarget } from "../actions";
import { GoalCard } from "./goal-card";
import { GoalForm, type ExerciseOption } from "./goal-form";

type Item = { goal: Goal; progress: GoalProgress };

/** Lista de metas de un año con «Nueva meta» y, si el año no está archivado, editar y borrar. */
export function GoalsScreen({
  items,
  editable,
  newYears,
  exercises,
}: {
  items: Item[];
  /** false en años pasados (archivo de solo lectura). */
  editable: boolean;
  /** Años en los que se puede crear una meta. */
  newYears: number[];
  exercises: ExerciseOption[];
}) {
  const [sheet, setSheet] = useState<{ kind: "new" } | { kind: "edit"; goal: Goal } | null>(null);
  const [notice, setNotice] = useState<string>();

  return (
    <div className="flex flex-col gap-3">
      {editable ? (
        <button type="button" className={primaryBtn} onClick={() => setSheet({ kind: "new" })}>
          Nueva meta
        </button>
      ) : null}
      <FormMessage message={notice} ok />

      {items.length ? (
        items.map(({ goal, progress }) => (
          <GoalCard key={goal.id} goal={goal} progress={progress}>
            {editable ? (
              <button
                type="button"
                onClick={() => {
                  setNotice(undefined);
                  setSheet({ kind: "edit", goal });
                }}
                className="mt-2 inline-flex min-h-11 items-center font-semibold text-ink underline-offset-4 hover:underline"
              >
                Cambiar o borrar
              </button>
            ) : null}
          </GoalCard>
        ))
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-muted-foreground">
          {editable ? "Aún no tienes metas este año. Crea la primera con «Nueva meta»." : "No hubo metas ese año."}
        </p>
      )}

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet?.kind === "edit" ? "Cambiar meta" : "Nueva meta"}>
        {sheet?.kind === "new" ? (
          <GoalForm
            years={newYears}
            exercises={exercises}
            onDone={() => {
              setNotice("Meta creada.");
              setSheet(null);
            }}
          />
        ) : null}
        {sheet?.kind === "edit" ? (
          <EditGoal
            key={sheet.goal.id}
            goal={sheet.goal}
            onDone={(msg) => {
              setNotice(msg);
              setSheet(null);
            }}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

function EditGoal({ goal, onDone }: { goal: Goal; onDone: (msg: string) => void }) {
  const [target, setTarget] = useState(numText(goal.target));
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <p className="font-semibold">{goalTitle(goal)}</p>
      <NumField label={`Nuevo objetivo (${goalUnit(goal)})`} value={target} onChange={setTarget} integer={goal.kind === "frequency"} />
      <FormMessage message={error} />
      <button
        type="button"
        className={primaryBtn}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await updateGoalTarget({ id: goal.id, target: parseDecimal(target) });
            if (!r.ok) return setError(r.error);
            onDone("Meta actualizada.");
          })
        }
      >
        Guardar
      </button>
      {confirm ? (
        <div className="flex flex-col gap-2 rounded-xl border border-warn/40 p-3">
          <p className="text-sm">¿Seguro? Se borrará la meta. Tus entrenos, comidas y medidas no cambian.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={ghostBtn} onClick={() => setConfirm(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className={dangerBtn}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteGoal(goal.id);
                  if (!r.ok) return setError(r.error);
                  onDone("Meta borrada.");
                })
              }
            >
              Borrar meta
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={cn(ghostBtn, "text-warn")} onClick={() => setConfirm(true)}>
          Borrar meta
        </button>
      )}
    </div>
  );
}
