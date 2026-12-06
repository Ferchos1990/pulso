import { formatKeyShort } from "@/lib/logic/dates";
import { goalTitle, GOAL_KIND_LABEL, madridDay, progressLine, type Goal, type GoalKind, type GoalProgress } from "@/lib/logic/goals";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";

/** Color de cada tipo de meta (colores de sección). */
export const KIND_COLOR: Record<GoalKind, string> = {
  frequency: "var(--gym)",
  distance: "var(--move)",
  strength: "var(--gym)",
  body: "var(--body)",
  nutrition: "var(--food)",
  free: "var(--caution)",
};

const dec = (v: number) => formatFixed(v, Number.isInteger(v) ? 0 : 1);

/**
 * Tarjeta de una meta: barra, valor actual, lo que falta, ritmo y, en metas semanales o
 * mensuales, los periodos cumplidos. Sin estado: la usan el cliente, Hoy, la revisión y el panel pro.
 */
export function GoalCard({
  goal,
  progress,
  compact = false,
  children,
  thirdPerson = false,
}: {
  goal: Goal;
  progress: GoalProgress;
  /** Versión corta para Hoy. */
  compact?: boolean;
  /** Acciones (editar, borrar). */
  children?: React.ReactNode;
  /** Panel del profesional: textos en tercera persona donde haga falta. */
  thirdPerson?: boolean;
}) {
  const color = KIND_COLOR[goal.kind];
  const p = progress;
  const title = goalTitle(goal);
  const periodic = !!p.periods && goal.kind !== "nutrition";
  const status = p.done ? "Cumplida" : p.onTrack == null ? null : p.onTrack ? "A buen ritmo" : "Por detrás";
  const statusColor = p.done || p.onTrack ? "var(--food)" : "var(--warn)";
  const pct = Math.round(p.fraction * 100);
  const pace = thirdPerson ? p.paceText.replace(/^Vas /, "Va ").replace(/ Vas /g, " Va ").replace(/^Te /, "Le ") : p.paceText;

  return (
    <article
      aria-label={title}
      className={cn("rounded-[18px] border border-line bg-surface", compact ? "p-3" : "p-4")}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {compact ? null : (
            <span className="text-xs font-semibold tracking-wide uppercase" style={{ color }}>
              {GOAL_KIND_LABEL[goal.kind]}
            </span>
          )}
          <h3 className={cn("font-semibold", compact ? "text-[15px]" : "text-lg leading-snug")}>{title}</h3>
        </div>
        {status ? (
          <span
            className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
            style={{ color: statusColor, background: `color-mix(in srgb, ${statusColor} 12%, transparent)` }}
          >
            {p.done ? "✓ " : ""}
            {status}
          </span>
        ) : null}
      </div>

      <div
        role="meter"
        aria-label={`Progreso: ${title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={progressLine(goal, p)}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2"
      >
        <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: p.done ? "var(--food)" : color }} />
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-semibold tabular-nums">{progressLine(goal, p)}</span>
        {p.remaining != null && p.remaining > 0 && !p.done ? (
          <span className="text-muted-foreground tabular-nums">
            {periodic ? `faltan ${dec(p.remaining)} ${p.unit} ${goal.period === "month" ? "este mes" : "esta semana"}` : `faltan ${dec(p.remaining)} ${p.unit}`}
          </span>
        ) : null}
      </div>

      {compact ? null : (
        <>
          <p className="mt-1.5 text-sm text-muted-foreground">{pace}</p>
          {p.periods && p.periods.list.length ? <PeriodStrip progress={p} color={color} period={goal.period} /> : null}
          {goal.achievedAt ? (
            <p className="mt-1.5 text-sm font-semibold text-food">Cumplida el {formatKeyShort(madridDay(goal.achievedAt))}</p>
          ) : null}
        </>
      )}
      {children}
    </article>
  );
}

/** Últimos periodos (hasta 16): verde cumplido, rojo no cumplido, borde en curso. */
function PeriodStrip({ progress, color, period }: { progress: GoalProgress; color: string; period: Goal["period"] }) {
  const list = progress.periods!.list.slice(-16);
  return (
    <div className="mt-2">
      <ul className="flex flex-wrap gap-1" aria-label={`${period === "month" ? "Meses" : "Semanas"} recientes`}>
        {list.map((x) => {
          const st = x.met ? "cumplido" : x.closed ? "no cumplido" : "en curso";
          return (
            <li
              key={x.key}
              title={`${x.label}: ${st}`}
              aria-label={`${x.label}: ${st}${x.value != null ? ` (${dec(x.value)})` : ""}`}
              className={cn("size-4 rounded", !x.closed && !x.met && "border-2")}
              style={
                x.met
                  ? { background: "var(--food)" }
                  : x.closed
                    ? { background: "color-mix(in srgb, var(--warn) 70%, transparent)" }
                    : { borderColor: color }
              }
            />
          );
        })}
      </ul>
    </div>
  );
}
