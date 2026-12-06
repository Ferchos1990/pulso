"use client";

import { useId, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import type { Goal, GoalProgress } from "@/lib/logic/goals";
import { freeSteps, goalTitle, goalUnit } from "@/lib/logic/goals";
import { parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { NumField, TextField, numText } from "../../comida/_components/fields";
import { dangerBtn, ghostBtn, inputClass, labelClass, primaryBtn } from "../../comida/_components/ui";
import { deleteGoal, setFreeGoalState, updateFreeGoal, updateGoalTarget } from "../actions";
import { GoalCard } from "./goal-card";
import { GoalForm, type BodyNow, type ExerciseOption } from "./goal-form";

type Item = { goal: Goal; progress: GoalProgress };

const linkBtn = "inline-flex min-h-11 items-center font-semibold text-ink underline-offset-4 hover:underline";

/** Lista de metas de un año con «Nueva meta» y, si el año no está archivado, editar y borrar. */
export function GoalsScreen({
  items,
  editable,
  newYears,
  exercises,
  bodyNow,
  today,
}: {
  items: Item[];
  /** false en años pasados (archivo de solo lectura). */
  editable: boolean;
  /** Años en los que se puede crear una meta. */
  newYears: number[];
  exercises: ExerciseOption[];
  bodyNow: BodyNow;
  today: string;
}) {
  const [sheet, setSheet] = useState<{ kind: "new" } | { kind: "edit"; goal: Goal } | null>(null);
  const [notice, setNotice] = useState<string>();

  return (
    <div className="flex flex-col gap-3">
      {editable ? (
        <button
          type="button"
          className={cn(primaryBtn, "h-14 text-lg")}
          onClick={() => {
            setNotice(undefined);
            setSheet({ kind: "new" });
          }}
        >
          <span aria-hidden="true" className="mr-1.5 text-2xl leading-none">
            +
          </span>
          Nueva meta
        </button>
      ) : null}
      <FormMessage message={notice} ok />

      {items.length ? (
        items.map(({ goal, progress }) => (
          <GoalCard key={goal.id} goal={goal} progress={progress}>
            {editable ? (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                {goal.kind === "free" ? <FreeActions goal={goal} onNotice={setNotice} /> : null}
                <button
                  type="button"
                  onClick={() => {
                    setNotice(undefined);
                    setSheet({ kind: "edit", goal });
                  }}
                  className={linkBtn}
                >
                  Cambiar o borrar
                </button>
              </div>
            ) : null}
          </GoalCard>
        ))
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-muted-foreground">
          {editable
            ? "Aún no tienes metas este año. Crea la primera con «Nueva meta»: bajar 2 kg, correr 100 km, levantar 80 kg en press banca…"
            : "No hubo metas ese año."}
        </p>
      )}

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet?.kind === "edit" ? "Cambiar meta" : "Nueva meta"}>
        {sheet?.kind === "new" ? (
          <GoalForm
            years={newYears}
            exercises={exercises}
            bodyNow={bodyNow}
            today={today}
            onDone={() => {
              setNotice("Meta creada.");
              setSheet(null);
            }}
          />
        ) : null}
        {sheet?.kind === "edit" ? (
          sheet.goal.kind === "free" ? (
            <EditFreeGoal
              key={sheet.goal.id}
              goal={sheet.goal}
              onDone={(msg) => {
                setNotice(msg);
                setSheet(null);
              }}
            />
          ) : (
            <EditGoal
              key={sheet.goal.id}
              goal={sheet.goal}
              onDone={(msg) => {
                setNotice(msg);
                setSheet(null);
              }}
            />
          )
        ) : null}
      </Sheet>
    </div>
  );
}

/** Meta libre: sumar o quitar un paso y marcar o desmarcar como cumplida. */
function FreeActions({ goal, onNotice }: { goal: Goal; onNotice: (msg: string | undefined) => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const steps = freeSteps(goal);
  const doneSteps = Math.min(steps, goal.stepsDone ?? 0);
  const done = goal.achievedAt != null;
  const run = (input: { stepsDone: number | null; done: boolean }, msg: string) =>
    start(async () => {
      setError(undefined);
      onNotice(undefined);
      const r = await setFreeGoalState({ id: goal.id, ...input });
      if (!r.ok) return setError(r.error);
      onNotice(msg);
    });
  return (
    <>
      {steps && !done ? (
        <>
          <button
            type="button"
            disabled={pending}
            className={cn(ghostBtn, "h-11 px-4")}
            onClick={() => run({ stepsDone: doneSteps + 1, done: false }, doneSteps + 1 >= steps ? "¡Último paso! Meta cumplida." : "Paso apuntado.")}
          >
            + 1 paso
          </button>
          {doneSteps > 0 ? (
            <button type="button" disabled={pending} className={linkBtn} onClick={() => run({ stepsDone: doneSteps - 1, done: false }, "Paso quitado.")}>
              Quitar un paso
            </button>
          ) : null}
        </>
      ) : null}
      {done ? (
        <button
          type="button"
          disabled={pending}
          className={linkBtn}
          onClick={() => run({ stepsDone: steps ? Math.max(0, steps - 1) : null, done: false }, "Meta marcada como no cumplida.")}
        >
          Desmarcar
        </button>
      ) : (
        <button type="button" disabled={pending} className={cn(ghostBtn, "h-11 px-4")} onClick={() => run({ stepsDone: steps || null, done: true }, "¡Meta cumplida!")}>
          ✓ Marcar como cumplida
        </button>
      )}
      {error ? (
        <div className="w-full">
          <FormMessage message={error} />
        </div>
      ) : null}
    </>
  );
}

function DeleteGoal({ goal, pending, start, onDone, setError }: {
  goal: Goal;
  pending: boolean;
  start: (fn: () => Promise<void>) => void;
  onDone: (msg: string) => void;
  setError: (e: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <div className="flex flex-col gap-2 rounded-xl border border-warn/40 p-3">
      <p className="text-sm">
        ¿Seguro? Se borrará la meta.{goal.kind === "free" ? "" : " Tus entrenos, comidas y medidas no cambian."}
      </p>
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
  );
}

function EditGoal({ goal, onDone }: { goal: Goal; onDone: (msg: string) => void }) {
  const [target, setTarget] = useState(numText(goal.target));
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
      <DeleteGoal goal={goal} pending={pending} start={start} onDone={onDone} setError={setError} />
    </div>
  );
}

function EditFreeGoal({ goal, onDone }: { goal: Goal; onDone: (msg: string) => void }) {
  const [title, setTitle] = useState(goal.title ?? "");
  const [deadline, setDeadline] = useState(goal.deadline ?? "");
  const initialSteps = freeSteps(goal);
  const [withSteps, setWithSteps] = useState(initialSteps > 0);
  const [steps, setSteps] = useState(initialSteps ? String(initialSteps) : "");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const deadlineId = useId();
  return (
    <div className="flex flex-col gap-3">
      <TextField label="Tu meta" value={title} onChange={setTitle} maxLength={120} />
      <div className={labelClass}>
        <label htmlFor={deadlineId}>Fecha límite (opcional)</label>
        <input
          id={deadlineId}
          type="date"
          className={inputClass}
          value={deadline}
          min={`${goal.year}-01-01`}
          max={`${goal.year}-12-31`}
          onChange={(e) => setDeadline(e.target.value)}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
        <input type="checkbox" className="size-5 accent-[var(--caution)]" checked={withSteps} onChange={(e) => setWithSteps(e.target.checked)} />
        Seguir el progreso por pasos
      </label>
      {withSteps ? <NumField label="Número de pasos" value={steps} onChange={setSteps} integer /> : null}
      <FormMessage message={error} />
      <button
        type="button"
        className={primaryBtn}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await updateFreeGoal({ id: goal.id, title, deadline: deadline || null, steps: withSteps ? parseDecimal(steps) : 0 });
            if (!r.ok) return setError(r.error);
            onDone("Meta actualizada.");
          })
        }
      >
        Guardar
      </button>
      <DeleteGoal goal={goal} pending={pending} start={start} onDone={onDone} setError={setError} />
    </div>
  );
}
