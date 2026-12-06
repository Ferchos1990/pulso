"use client";

import Link from "next/link";
import { adjustedMeals, GOAL_TYPE_LABEL, goalTypeOf, kcalBand, type AdjustedTarget, type Goals, type Macros } from "@/lib/logic/nutrition";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { useDay } from "./day-state";
import { DAY_STATUS, panelClass } from "./ui";

/** Total del día: se actualiza al instante con los cambios optimistas (useDay). */
export function DayTotals() {
  const { evalDay, goals, adjusted } = useDay();
  return <DayTotalsView evalDay={evalDay} goals={goals} adjusted={adjusted} />;
}

function DayTotalsView({
  evalDay,
  goals,
  adjusted,
}: {
  evalDay: ReturnType<typeof useDay>["evalDay"];
  goals: Goals;
  adjusted: AdjustedTarget | null;
}) {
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
      {adjusted ? <AdjustedBox adjusted={adjusted} evalDay={evalDay} /> : null}
      <MacroBars totals={t} target={goals} band={kcalBand(goals.kcal, goalTypeOf(goals), "day")} className="mt-3" />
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
  band,
  className,
}: {
  totals: Macros;
  target: Macros;
  /** Rango de kcal con el que cumple (tanda 6): se sombrea en la barra de calorías. */
  band?: { min: number; max: number };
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
      {band ? (
        <KcalRangeBar value={totals.kcal} target={target.kcal} band={band} className={showKcal ? "mb-1" : "mb-1"} label={`Calorías ${label}`} />
      ) : (
        <Bar value={totals.kcal} max={target.kcal} color="var(--food)" className={showKcal ? "mb-2.5" : "mb-3"} label={`Calorías ${label}`} />
      )}
      {band ? (
        <p className="mb-2.5 text-xs text-muted-foreground tabular-nums">
          Franja sombreada: cumple entre {formatFixed(band.min)} y {formatFixed(band.max)} kcal
        </p>
      ) : null}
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

/**
 * Barra de calorías con el rango que cumple sombreado y una marca en el objetivo (tanda 6).
 * Se pinta en rojo si pasa del máximo del rango.
 */
function KcalRangeBar({
  value,
  target,
  band,
  className,
  label,
}: {
  value: number;
  target: number;
  band: { min: number; max: number };
  className?: string;
  label: string;
}) {
  const scale = Math.max(band.max * 1.12, target, value, 1);
  const at = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  const over = value > band.max;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(target)}
      aria-valuenow={Math.round(value)}
      aria-valuetext={`${formatFixed(value)} de ${formatFixed(target)} kcal; cumple entre ${formatFixed(band.min)} y ${formatFixed(band.max)}`}
      className={cn("relative h-3 overflow-hidden rounded-full bg-surface-2", className)}
    >
      <i aria-hidden className="absolute inset-y-0 bg-food/25" style={{ left: at(band.min), width: `calc(${at(band.max)} - ${at(band.min)})` }} />
      <i aria-hidden className="absolute inset-y-0 left-0 rounded-full" style={{ width: at(value), background: over ? "var(--warn)" : "var(--food)" }} />
      <i aria-hidden className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: at(target) }} />
    </div>
  );
}

/** Objetivo ajustado de hoy junto al fijo (tanda 6). Es una guía; el cumplimiento usa el fijo. */
function AdjustedBox({ adjusted, evalDay }: { adjusted: AdjustedTarget; evalDay: ReturnType<typeof useDay>["evalDay"] }) {
  const diff = adjusted.kcal - adjusted.fixed;
  const { left } = adjustedMeals(adjusted, evalDay);
  return (
    <div className="mt-3 rounded-xl bg-surface-2 p-3" aria-label="Objetivo ajustado de hoy">
      <div className="flex items-baseline justify-between gap-2">
        <b>Objetivo de hoy (ajustado)</b>
        <span className="text-xl font-semibold tabular-nums">{formatFixed(adjusted.kcal)} kcal</span>
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {diff === 0
          ? `Igual que tu objetivo fijo (${formatFixed(adjusted.fixed)} kcal): no hay nada que compensar.`
          : `${diff > 0 ? "+" : "−"}${formatFixed(Math.abs(diff))} kcal sobre tu objetivo fijo de ${formatFixed(adjusted.fixed)} para compensar ${
              adjusted.binding === "month" ? "el mes" : "la semana"
            }.`}{" "}
        {left > 0 ? `Te quedan ${formatFixed(left)} kcal hoy.` : "Ya has llegado al objetivo ajustado de hoy."}
      </p>
      {adjusted.warning ? (
        <p className="mt-1 text-sm font-semibold" style={{ color: "var(--warn)" }}>
          {adjusted.warning}
        </p>
      ) : null}
    </div>
  );
}
