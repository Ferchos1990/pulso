"use client";

import { useId, useState } from "react";
import type { PrepFood } from "@/lib/logic/meal-prep";
import { foodsTotals } from "@/lib/logic/meal-prep";
import { filterFoods, macrosForGrams, normalizeName } from "@/lib/logic/nutrition";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import type { FoodView } from "../../data";
import { ghostBtn, inputClass, labelClass } from "../../_components/ui";

/**
 * Lista de alimentos de la base con sus gramos (ingredientes de un lote o comida suelta).
 * Los valores se calculan con el catálogo; el servidor los vuelve a calcular al guardar.
 */
export function FoodListEditor({
  value,
  onChange,
  foods,
  max,
  addLabel = "+ Añadir alimento",
  totalLabel = "Total",
}: {
  value: PrepFood[];
  onChange: (v: PrepFood[]) => void;
  foods: FoodView[];
  max: number;
  addLabel?: string;
  totalLabel?: string;
}) {
  const [adding, setAdding] = useState(value.length === 0);
  const [q, setQ] = useState("");
  const searchId = useId();
  const byId = new Map(foods.map((f) => [f.id, f]));
  const results = adding ? filterFoods(foods, normalizeName(q), null).slice(0, 8) : [];
  const t = foodsTotals(value);

  function setGrams(k: number, raw: string) {
    const f = value[k]!;
    const g = parseDecimal(raw);
    const food = f.foodId ? byId.get(f.foodId) : undefined;
    const per = food ?? (f.grams ? { kcal: (f.kcal / f.grams) * 100, protein: (f.protein / f.grams) * 100, carbs: (f.carbs / f.grams) * 100, fat: (f.fat / f.grams) * 100 } : null);
    const v = per ? macrosForGrams(per, g) : { kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat };
    onChange(value.map((x, j) => (j === k ? { ...x, grams: g, ...v } : x)));
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {value.map((f, k) => (
            <li key={k} className="flex items-center gap-2 px-2.5 py-1.5">
              <span className="min-w-0 grow">
                <span className="block truncate font-semibold">{f.name}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {formatFixed(f.kcal)} kcal · P {formatFixed(f.protein, 1)} g
                </span>
              </span>
              <label className="sr-only" htmlFor={`${searchId}-g${k}`}>
                Gramos de {f.name}
              </label>
              <input
                id={`${searchId}-g${k}`}
                inputMode="decimal"
                className={`${inputClass} w-20 text-right`}
                value={f.grams ? String(f.grams).replace(".", ",") : ""}
                onChange={(e) => setGrams(k, e.target.value)}
              />
              <span className="text-sm text-muted-foreground">g</span>
              <button
                type="button"
                aria-label={`Quitar ${f.name}`}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-xl text-muted-foreground hover:bg-surface-2"
                onClick={() => onChange(value.filter((_, j) => j !== k))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length ? (
        <p className="text-sm text-muted-foreground tabular-nums">
          {totalLabel}: {formatFixed(t.kcal)} kcal · P {formatFixed(t.protein)} · H {formatFixed(t.carbs)} · G {formatFixed(t.fat)} g
        </p>
      ) : null}
      {adding ? (
        <div className="flex flex-col gap-1.5">
          <div className={labelClass}>
            <label htmlFor={searchId}>Buscar en tus alimentos y la base</label>
            <input id={searchId} className={inputClass} type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {results.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {results.map((food) => (
                <li key={food.id}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full flex-col px-3 py-1.5 text-left hover:bg-surface-2"
                    onClick={() => {
                      const g = food.portion || 100;
                      onChange([...value, { foodId: food.id, name: food.name, grams: g, ...macrosForGrams(food, g) }].slice(0, max));
                      setQ("");
                      setAdding(false);
                    }}
                  >
                    <span className="font-semibold">{food.name}</span>
                    <span className="text-sm text-muted-foreground">{formatFixed(food.kcal)} kcal por 100 g</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Sin resultados.</p>
          )}
          {value.length ? (
            <button type="button" className={ghostBtn} onClick={() => setAdding(false)}>
              Cancelar
            </button>
          ) : null}
        </div>
      ) : value.length < max ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center self-start font-semibold text-food underline-offset-4 hover:underline"
          onClick={() => {
            setQ("");
            setAdding(true);
          }}
        >
          {addLabel}
        </button>
      ) : null}
    </div>
  );
}
