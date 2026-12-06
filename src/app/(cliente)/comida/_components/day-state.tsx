"use client";

import { createContext, use, useOptimistic, useState, useTransition } from "react";
import { evaluateDay, type AdjustedTarget, type DayEval, type Goals, type Mark, type Meal, type MealPlan } from "@/lib/logic/nutrition";
import { applyDayChange, type DayChange, type DayState } from "@/lib/logic/optimistic";
import type { EntryView } from "../data";

/*
 * Estado del día en el navegador con actualizaciones optimistas (React useOptimistic):
 * al añadir, editar, quitar o marcar, el cambio y los totales se ven al instante y el guardado
 * va por detrás. Cuando el servidor responde, la pantalla se actualiza con lo guardado; si falla,
 * el cambio se deshace solo y se muestra el error.
 */

type Result = { ok: true } | { ok: false; error: string };
export type EntryChange = DayChange<EntryView>;

type Ctx = {
  entries: EntryView[];
  evalDay: DayEval;
  goals: Goals;
  /** Objetivo ajustado de hoy (tanda 6); null en días pasados. */
  adjusted: AdjustedTarget | null;
  error?: string;
  clearError: () => void;
  /** Aplica el cambio al momento y guarda en segundo plano. */
  run: (change: EntryChange, save: () => Promise<Result>) => void;
};

const DayCtx = createContext<Ctx | null>(null);

export function useDay(): Ctx {
  const ctx = use(DayCtx);
  if (!ctx) throw new Error("useDay fuera de <DayProvider>");
  return ctx;
}

const OFFLINE = "Sin conexión: no se ha guardado el cambio. Inténtalo de nuevo.";

export function DayProvider({
  entries,
  marks,
  goals,
  plan,
  adjusted = null,
  children,
}: {
  adjusted?: AdjustedTarget | null;
  entries: EntryView[];
  marks: Partial<Record<Meal, Mark>>;
  goals: Goals;
  plan: MealPlan | null;
  children: React.ReactNode;
}) {
  const [state, apply] = useOptimistic<DayState<EntryView>, EntryChange>({ entries, marks }, applyDayChange);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  const run: Ctx["run"] = (change, save) => {
    setError(undefined);
    startTransition(async () => {
      apply(change);
      try {
        const r = await save();
        if (!r.ok) setError(r.error);
      } catch {
        setError(OFFLINE);
      }
    });
  };

  const evalDay = evaluateDay(state, goals, plan);
  return (
    <DayCtx value={{ entries: state.entries, evalDay, goals, adjusted, error, clearError: () => setError(undefined), run }}>
      {children}
    </DayCtx>
  );
}
