"use client";

import { useId, useState, useTransition } from "react";
import { BarChart, LineChart, type Series } from "@/components/charts";
import { FormMessage } from "@/components/form/form-message";
import { formatKeyShort } from "@/lib/logic/dates";
import {
  freeSteps,
  GOAL_KIND_LABEL,
  GOAL_STATUS_LABEL,
  goalShortTitle,
  goalStatus,
  goalTitle,
  goalUnit,
  goalValueText,
  requiredPace,
  type Goal,
  type GoalProgress,
  type GoalSeries,
  madridDay,
} from "@/lib/logic/goals";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { NumField, TextField, numText } from "../../comida/_components/fields";
import { dangerBtn, ghostBtn, inputClass, labelClass, primaryBtn } from "../../comida/_components/ui";
import { deleteGoal, setFreeGoalState, updateFreeGoal, updateGoalTarget } from "../actions";
import { KIND_COLOR } from "./goal-card";
import { GoalIcon, GoalMeter, STATUS_COLOR } from "./goal-row";

export type GoalItem = { goal: Goal; progress: GoalProgress; series?: GoalSeries | null };

const dec = (v: number) => formatFixed(v, Number.isInteger(v) ? 0 : 1);
const h3 = "mb-2 text-[15px] font-semibold";

/** Detalle de una meta: valor, ritmo necesario, evolución, historial y acciones. */
export function GoalDetail({
  item,
  editable,
  today,
  onEdit,
  onNotice,
  onDeleted,
}: {
  item: GoalItem;
  editable: boolean;
  today: string;
  onEdit: () => void;
  onNotice: (msg: string | undefined) => void;
  onDeleted: (msg: string) => void;
}) {
  const { goal, progress: p, series } = item;
  const st = goalStatus(p);
  const color = KIND_COLOR[goal.kind];
  const value = goalValueText(goal, p);
  const pace = requiredPace(goal, p, today);
  const full = goalTitle(goal);
  // La frase antigua del ritmo solo si no hay «ritmo necesario» (evita «unos 0 km a fin de año»).
  const showPaceText = !p.done && !pace && !!p.paceText;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <GoalIcon kind={goal.kind} />
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-wide uppercase" style={{ color }}>
            {GOAL_KIND_LABEL[goal.kind]}
          </p>
          {full !== goalShortTitle(goal) ? <p className="text-[15px] text-muted-foreground">{full}</p> : null}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-heading text-4xl leading-none font-bold tabular-nums">{value || GOAL_STATUS_LABEL[st]}</span>
          <span
            className="rounded-full px-2.5 py-0.5 text-sm font-semibold"
            style={{ color: STATUS_COLOR[st], background: `color-mix(in srgb, ${STATUS_COLOR[st]} 13%, transparent)` }}
          >
            {st === "done" ? "✓ " : ""}
            {GOAL_STATUS_LABEL[st]}
          </span>
        </div>
        <GoalMeter goal={goal} progress={p} className="mt-3 h-2.5" />
        {pace ? <p className="mt-3 text-base font-semibold">{pace}</p> : null}
        {showPaceText ? <p className="mt-1 text-sm text-muted-foreground">{p.paceText}</p> : null}
      </div>

      {series ? <Evolution series={series} color={color} /> : null}

      <History goal={goal} progress={p} color={color} />

      {editable ? (
        <div className="flex flex-col gap-2">
          {goal.kind === "free" ? <FreeActions goal={goal} onNotice={onNotice} /> : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={ghostBtn} onClick={onEdit}>
              Cambiar
            </button>
            <DeleteGoal goal={goal} onDone={onDeleted} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Gráfico de la evolución (charts.tsx). */
function Evolution({ series, color }: { series: GoalSeries; color: string }) {
  const labels = series.points.map((x) => x.label);
  const titles = series.points.map((x) => x.title);
  const main: Series = { name: series.name, color, values: series.points.map((x) => x.value), unit: series.unit, decimals: series.decimals };
  const label = `Evolución: ${series.name}`;
  return (
    <section aria-label="Evolución">
      <h3 className={h3}>Evolución</h3>
      {series.type === "bar" ? (
        <BarChart
          labels={labels}
          titles={titles}
          series={[main]}
          goal={series.goal}
          goalLabel="Objetivo"
          decimals={series.decimals}
          height={180}
          label={label}
          empty="Aún no hay datos para el gráfico."
        />
      ) : (
        <LineChart
          labels={labels}
          titles={titles}
          series={
            series.expected
              ? [main, { name: "Ritmo para llegar", color: "var(--muted-ink)", values: series.expected, unit: series.unit, decimals: series.decimals, line: true }]
              : [main]
          }
          goal={series.goal}
          goalLabel="Objetivo"
          decimals={series.decimals}
          zero={!!series.expected}
          connect
          height={180}
          label={label}
          empty="Aún no hay datos para el gráfico."
        />
      )}
    </section>
  );
}

/** Periodos recientes y fechas (creada, cumplida, fecha límite). */
function History({ goal, progress, color }: { goal: Goal; progress: GoalProgress; color: string }) {
  const list = progress.periods?.list.slice(-16) ?? [];
  const word = goal.period === "month" ? "Meses" : "Semanas";
  return (
    <section aria-label="Historial">
      <h3 className={h3}>Historial</h3>
      {list.length ? (
        <div className="mb-3">
          <ul className="flex flex-wrap gap-1" aria-label={`${word} recientes`}>
            {list.map((x) => {
              const s = x.met ? "cumplido" : x.closed ? "no cumplido" : "en curso";
              return (
                <li
                  key={x.key}
                  title={`${x.label}: ${s}`}
                  aria-label={`${x.label}: ${s}${x.value != null ? ` (${dec(x.value)})` : ""}`}
                  className={cn("size-5 rounded", !x.closed && !x.met && "border-2")}
                  style={
                    x.met
                      ? { background: "var(--food)" }
                      : x.closed
                        ? { background: "color-mix(in srgb, var(--caution) 70%, transparent)" }
                        : { borderColor: color }
                  }
                />
              );
            })}
          </ul>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {progress.periods!.met} de {progress.periods!.total} {word.toLowerCase()} cumplidas · verde cumplida, naranja no cumplida
          </p>
        </div>
      ) : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
        <dt className="text-muted-foreground">Creada</dt>
        <dd>{formatKeyShort(madridDay(goal.createdAt))}</dd>
        {goal.kind === "free" && goal.deadline ? (
          <>
            <dt className="text-muted-foreground">Fecha límite</dt>
            <dd>{formatKeyShort(goal.deadline)}</dd>
          </>
        ) : null}
        {goal.achievedAt ? (
          <>
            <dt className="text-muted-foreground">Cumplida</dt>
            <dd className="font-semibold text-food">{formatKeyShort(madridDay(goal.achievedAt))}</dd>
          </>
        ) : null}
      </dl>
    </section>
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
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pending}
            className={ghostBtn}
            onClick={() => run({ stepsDone: doneSteps + 1, done: false }, doneSteps + 1 >= steps ? "¡Último paso! Meta cumplida." : "Paso apuntado.")}
          >
            + 1 paso
          </button>
          <button
            type="button"
            disabled={pending || doneSteps === 0}
            className={ghostBtn}
            onClick={() => run({ stepsDone: doneSteps - 1, done: false }, "Paso quitado.")}
          >
            Quitar un paso
          </button>
        </div>
      ) : null}
      {done ? (
        <button
          type="button"
          disabled={pending}
          className={ghostBtn}
          onClick={() => run({ stepsDone: steps ? Math.max(0, steps - 1) : null, done: false }, "Meta marcada como no cumplida.")}
        >
          Desmarcar como cumplida
        </button>
      ) : (
        <button type="button" disabled={pending} className={primaryBtn} onClick={() => run({ stepsDone: steps || null, done: true }, "¡Meta cumplida!")}>
          ✓ Marcar como cumplida
        </button>
      )}
      <FormMessage message={error} />
    </>
  );
}

function DeleteGoal({ goal, onDone }: { goal: Goal; onDone: (msg: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  if (!confirm) {
    return (
      <button type="button" className={cn(ghostBtn, "text-warn")} onClick={() => setConfirm(true)}>
        Borrar
      </button>
    );
  }
  return (
    <div className="col-span-2 flex flex-col gap-2 rounded-xl border border-warn/40 p-3">
      <p className="text-sm">¿Seguro? Se borrará la meta.{goal.kind === "free" ? "" : " Tus entrenos, comidas y medidas no cambian."}</p>
      <FormMessage message={error} />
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
  );
}

/** Cambiar el objetivo (metas que no son libres). */
export function EditGoal({ goal, onDone }: { goal: Goal; onDone: (msg: string) => void }) {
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
    </div>
  );
}

/** Cambiar el texto, la fecha límite o los pasos de una meta libre. */
export function EditFreeGoal({ goal, onDone }: { goal: Goal; onDone: (msg: string) => void }) {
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
    </div>
  );
}
