"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import { foodsTotals, servingsLabel, withGrams, type PrepSlot, type PrepStatus } from "@/lib/logic/meal-prep";
import { MEAL_LABEL } from "@/lib/logic/nutrition";
import { tempId } from "@/lib/logic/optimistic";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { followSlot, resetSlotAnswer, skipSlot } from "../meal-prep/actions";
import { useDay } from "./day-state";
import { chipClass, ghostBtn, inputClass, primaryBtn } from "./ui";

/**
 * Meal prep de una toma (tanda 7): lo planificado y «Cumplí el meal prep» (anota sus alimentos
 * con un toque, con la cantidad ajustable) o «Comí otra cosa» (abre el añadido manual y la marca
 * como no seguida). El cumplimiento de la toma se sigue calculando con lo anotado.
 */
export function PrepMeal({ slot, onOther }: { slot: PrepSlot; onOther: () => void }) {
  const { run } = useDay();
  const [status, setStatus] = useState<PrepStatus | null>(slot.status);
  const [adjust, setAdjust] = useState(false);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();
  const t = foodsTotals(slot.foods);
  const meal = MEAL_LABEL[slot.meal].toLowerCase();

  function follow(grams: number[] | null) {
    const foods = grams ? withGrams(slot.foods, grams) : slot.foods;
    if (!foods.length) return setError("Indica la cantidad de algún alimento.");
    setError(undefined);
    const before = status;
    setStatus("followed");
    run(
      {
        t: "addMany",
        entries: foods.map((f) => ({ id: tempId(), meal: slot.meal, name: f.name, foodId: f.foodId, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })),
      },
      async () => {
        const r = await followSlot({ slotId: slot.id, grams });
        if (!r.ok) setStatus(before);
        return r;
      },
    );
  }

  function answer(next: PrepStatus | null) {
    const before = status;
    setStatus(next);
    setError(undefined);
    start(async () => {
      try {
        const r = next === "skipped" ? await skipSlot({ slotId: slot.id }) : await resetSlotAnswer({ slotId: slot.id });
        if (!r.ok) {
          setStatus(before);
          setError(r.error);
        }
      } catch {
        setStatus(before);
        setError("Sin conexión: no se ha guardado el cambio. Inténtalo de nuevo.");
      }
    });
  }

  return (
    <div className="mt-3 rounded-xl border border-food/40 bg-food/8 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-food uppercase">Meal prep</span>
        {slot.proposedBy ? <span className="text-xs font-semibold text-food">Propuesto por {slot.proposedBy}</span> : null}
      </div>
      <p className="font-semibold">{slot.name}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {slot.batchId ? `${servingsLabel(slot.servings)} · ` : ""}
        {formatFixed(t.kcal)} kcal · P {formatFixed(t.protein)} · H {formatFixed(t.carbs)} · G {formatFixed(t.fat)} g
      </p>
      <p className="mt-0.5 text-sm text-muted-foreground">{slot.foods.map((f) => `${f.name} ${formatFixed(f.grams)} g`).join(" · ")}</p>

      {status === null ? (
        <>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button type="button" className={cn(primaryBtn, "px-2 text-[15px]")} onClick={() => follow(null)}>
              Cumplí el meal prep
            </button>
            <button
              type="button"
              className={cn(ghostBtn, "px-2 text-[15px]")}
              onClick={() => {
                answer("skipped");
                onOther();
              }}
            >
              Comí otra cosa
            </button>
          </div>
          <button
            type="button"
            className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-food underline-offset-4 hover:underline"
            onClick={() => setAdjust(true)}
          >
            Ajustar la cantidad antes de anotar
          </button>
        </>
      ) : (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[15px]">
          <b style={{ color: status === "followed" ? "var(--food)" : "var(--warn)" }}>
            {status === "followed" ? "✓ Meal prep seguido" : "Comiste otra cosa"}
          </b>
          <button
            type="button"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => answer(null)}
            aria-label={`Deshacer la respuesta del meal prep de ${meal} (lo anotado no se borra)`}
          >
            Deshacer
          </button>
        </p>
      )}
      <FormMessage message={error} />

      <Sheet open={adjust} onClose={() => setAdjust(false)} title={`Ajustar ${meal}`}>
        {adjust ? (
          <AdjustForm
            slot={slot}
            onSubmit={(grams) => {
              follow(grams);
              setAdjust(false);
            }}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

/** Cantidad de cada alimento antes de anotarlo (0 lo quita). Atajos: ½, ¾, 1, 1½ ración. */
function AdjustForm({ slot, onSubmit }: { slot: PrepSlot; onSubmit: (grams: number[]) => void }) {
  const base = slot.foods.map((f) => f.grams);
  const [grams, setGrams] = useState(base.map((g) => String(g).replace(".", ",")));
  const nums = grams.map((g) => parseDecimal(g));
  const t = foodsTotals(withGrams(slot.foods, nums));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(nums);
      }}
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cantidad de todo">
        {[0.5, 0.75, 1, 1.5].map((k) => (
          <button
            key={k}
            type="button"
            className={chipClass}
            onClick={() => setGrams(base.map((g) => String(Math.round(g * k * 10) / 10).replace(".", ",")))}
          >
            {k === 1 ? "Todo" : `× ${String(k).replace(".", ",")}`}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {slot.foods.map((f, i) => (
          <li key={i} className="flex items-center gap-2 px-3 py-1.5">
            <label htmlFor={`adj-${slot.id}-${i}`} className="min-w-0 grow truncate font-semibold">
              {f.name}
            </label>
            <input
              id={`adj-${slot.id}-${i}`}
              inputMode="decimal"
              className={`${inputClass} w-24 text-right`}
              value={grams[i]}
              onChange={(e) => setGrams(grams.map((g, j) => (j === i ? e.target.value : g)))}
            />
            <span className="text-sm text-muted-foreground">g</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground tabular-nums">
        Se anotará: {formatFixed(t.kcal)} kcal · P {formatFixed(t.protein)} · H {formatFixed(t.carbs)} · G {formatFixed(t.fat)} g
      </p>
      <button type="submit" className={primaryBtn}>
        Anotar y marcar como cumplido
      </button>
    </form>
  );
}
