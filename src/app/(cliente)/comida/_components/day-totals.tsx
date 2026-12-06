"use client";

import Link from "next/link";
import { GOAL_TYPE_LABEL, goalTypeOf, type Goals, type Macros } from "@/lib/logic/nutrition";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { useDay } from "./day-state";
import { DAY_STATUS, panelClass } from "./ui";

/** Total del día: se actualiza al instante con los cambios optimistas (useDay). */
export function DayTotals() {
  const { evalDay, goals } = useDay();
  return <DayTotalsView evalDay={evalDay} goals={goals} />;
}

function DayTotalsView({ evalDay, goals }: { evalDay: ReturnType<typeof useDay>["evalDay"]; goals: Goals }) {
  const t = evalDay.totals;
  const over = t.kcal > goals.kcal;
  const st = evalDay.status ? DAY_STATUS[evalDay.status] : null;
  return (
    <section aria-label="Total del día" className={cn(panelClass, "mt-3")}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="font-heading text-5xl leading-none font-bold tabular-nums">{formatFixed(t.kcal)}</div>
          <div className="text-[15px] text-muted-foreground">de {formatFixed(goals.kcal)} kcal</div>
          <span className="mt-1.5 inline-flex rounded-full bg-food/12 px-2.5 py-0.5 text-sm font-semibold text-food">
            Objetivo: {GOAL_TYPE_LABEL[goalTypeOf(goals)]}
          </span>
          <Link href="/ajustes#objetivos" className="mt-1 inline-flex min-h-11 items-center font-semibold text-food underline-offset-4 hover:underline">
            Cambiar objetivo
          </Link>
        </div>
        <div className="text-right">
          <div className="text-3xl font-semibold tabular-nums" style={{ color: over ? "var(--warn)" : "var(--food)" }}>
            {formatFixed(Math.abs(goals.kcal - t.kcal))}
          </div>
          <div className="text-[15px] text-muted-foreground">{over ? "por encima" : "restantes"}</div>
        </div>
      </div>
      <MacroBars totals={t} target={goals} className="mt-3" />
      {st ? (
        <p className="mt-3" style={{ color: st.color }}>
          <b>{st.label}</b>{" "}
          <span className="text-sm text-muted-foreground">
            · {evalDay.status === "open" ? "Faltan tomas por anotar o marcar" : evalDay.why}
          </span>
        </p>
      ) : null}
    </section>
  );
}

/**
 * Barras de kcal, proteína, hidratos y grasa frente a un objetivo. Las usan el total del día y
 * cada toma (tanda 5) con los mismos colores: kcal y hidratos verde, proteína azul, grasa violeta.
 */
export function MacroBars({
  totals,
  target,
  label = "del día",
  showKcal = false,
  className,
}: {
  totals: Macros;
  target: Macros;
  /** Para las etiquetas accesibles: «del día», «del desayuno»… */
  label?: string;
  /** Muestra encima de la barra «X / Y kcal» (en el total del día ya está en grande). */
  showKcal?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      {showKcal ? (
        <div className="flex justify-between text-sm">
          <span className="font-semibold">Calorías</span>
          <span className="text-muted-foreground tabular-nums">
            {formatFixed(totals.kcal)} / {formatFixed(target.kcal)} kcal
          </span>
        </div>
      ) : null}
      <Bar value={totals.kcal} max={target.kcal} color="var(--food)" className={showKcal ? "mb-2.5" : "mb-3"} label={`Calorías ${label}`} />
      <div className="flex flex-col gap-2.5">
        <MacroBar label="Proteína" a11y={`Proteína ${label}`} value={totals.protein} goal={target.protein} color="var(--gym)" />
        <MacroBar label="Hidratos" a11y={`Hidratos ${label}`} value={totals.carbs} goal={target.carbs} color="var(--food)" />
        <MacroBar label="Grasa" a11y={`Grasa ${label}`} value={totals.fat} goal={target.fat} color="var(--body)" />
      </div>
    </div>
  );
}

function MacroBar({ label, a11y, value, goal, color }: { label: string; a11y: string; value: number; goal: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatFixed(value)} / {formatFixed(goal)} g
        </span>
      </div>
      <Bar value={value} max={goal} color={color} label={a11y} />
    </div>
  );
}

function Bar({ value, max, color, className, label }: { value: number; max: number; color: string; className?: string; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      className={cn("h-2.5 overflow-hidden rounded-full bg-surface-2", className)}
    >
      <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
