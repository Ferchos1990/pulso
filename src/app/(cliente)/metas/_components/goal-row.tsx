import { GOAL_STATUS_LABEL, goalShortTitle, goalStatus, goalValueText, type Goal, type GoalKind, type GoalProgress, type GoalStatus } from "@/lib/logic/goals";
import { cn } from "@/lib/utils";
import { KIND_COLOR } from "./goal-card";

/*
 * Fila compacta de una meta (tanda 7): icono del tipo en su color de sección, nombre corto,
 * valor actual sobre el objetivo y la barra debajo. Sin estado: la usan la pantalla de Metas
 * (dentro de un botón que abre el detalle) y la tarjeta de Hoy (dentro de un enlace).
 */

/** Color de la barra: verde cumplida o a buen ritmo, naranja por detrás, gris si aún no se sabe. */
export const STATUS_COLOR: Record<GoalStatus, string> = {
  done: "var(--food)",
  onTrack: "var(--food)",
  behind: "var(--caution)",
  pending: "var(--muted-ink)",
};

const svg = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  className: "size-5",
};

/** Icono de cada tipo de meta (los de las pestañas de Pulso, más calendario y bandera). */
export function GoalIcon({ kind, className }: { kind: GoalKind; className?: string }) {
  const color = KIND_COLOR[kind];
  return (
    <span
      aria-hidden
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", className)}
      style={{ color, background: `color-mix(in srgb, ${color} 13%, transparent)` }}
    >
      {kind === "body" ? (
        <svg {...svg}>
          <rect x="4" y="5" width="16" height="14" rx="4" />
          <path d="M9 10a4 4 0 0 1 6 0M12 10l1.5-1.5" />
        </svg>
      ) : kind === "distance" ? (
        <svg {...svg}>
          <path d="M4 18c3-1 4-5 7-6s4 3 9-6" />
          <circle cx="4" cy="18" r="1.6" />
          <circle cx="20" cy="6" r="1.6" />
        </svg>
      ) : kind === "strength" ? (
        <svg {...svg}>
          <path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12" />
        </svg>
      ) : kind === "frequency" ? (
        <svg {...svg}>
          <rect x="4" y="5" width="16" height="15" rx="3" />
          <path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4" />
        </svg>
      ) : kind === "nutrition" ? (
        <svg {...svg}>
          <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 4-3 8h3" />
        </svg>
      ) : (
        <svg {...svg}>
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
      )}
    </span>
  );
}

/** Barra de progreso con role="meter". */
export function GoalMeter({ goal, progress, className }: { goal: Goal; progress: GoalProgress; className?: string }) {
  const st = goalStatus(progress);
  const pct = Math.round((progress.done ? 1 : progress.fraction) * 100);
  const value = goalValueText(goal, progress);
  return (
    <span
      role="meter"
      aria-label={`Progreso: ${goalShortTitle(goal)}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${value ? `${value}, ` : ""}${GOAL_STATUS_LABEL[st].toLowerCase()}`}
      className={cn("block h-2 overflow-hidden rounded-full bg-surface-2", className)}
    >
      <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: STATUS_COLOR[st] }} />
    </span>
  );
}

/** Contenido de la fila (va dentro de un botón o un enlace de al menos 44 px). */
export function GoalRowContent({ goal, progress }: { goal: Goal; progress: GoalProgress }) {
  const st = goalStatus(progress);
  const value = goalValueText(goal, progress);
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <GoalIcon kind={goal.kind} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-semibold">{goalShortTitle(goal)}</span>
          <span className="flex shrink-0 items-baseline gap-1 text-sm tabular-nums text-muted-foreground">
            {st === "done" ? (
              <b aria-hidden className="text-base text-food">
                ✓
              </b>
            ) : null}
            {value}
            <span className="sr-only">. {GOAL_STATUS_LABEL[st]}</span>
          </span>
        </span>
        <GoalMeter goal={goal} progress={progress} />
      </span>
    </span>
  );
}

/** Clases de la lista de filas (como «Lo último» en Hoy). */
export const goalListClass = "divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface";
export const goalRowClass = "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 focus-visible:bg-surface-2";
