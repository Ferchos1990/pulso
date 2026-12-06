"use client";

import { useMemo, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import { filterFoods, FOOD_CATEGORIES, FOOD_CATEGORY_LABEL, type FoodCategory } from "@/lib/logic/nutrition";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { createFood, deleteFood, updateFood } from "../actions";
import { FoodForm, type FoodValues } from "../_components/food-picker";
import { chipClass, ghostBtn, inputClass, panelClass, primaryBtn } from "../_components/ui";
import type { FoodView } from "../data";

type Owner = "all" | "mine" | "base";
const OWNER_LABEL: Record<Owner, string> = { all: "Todos", mine: "Míos", base: "Base" };
const PAGE = 100;

type SheetState = { kind: "new" } | { kind: "edit"; food: FoodView } | { kind: "base"; food: FoodView } | { kind: "copy"; food: FoodView } | null;

/**
 * Lista de alimentos con buscador y filtros. Los propios se editan y borran aquí mismo; los
 * base no se editan: «Duplicar y editar» crea una copia propia.
 */
export function FoodLibrary({ initialFoods }: { initialFoods: FoodView[] }) {
  const [foods, setFoods] = useState(initialFoods);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<FoodCategory | null>(null);
  const [owner, setOwner] = useState<Owner>("all");
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, startTransition] = useTransition();

  const list = useMemo(
    () => filterFoods(foods, q, category).filter((f) => owner === "all" || (owner === "mine" ? f.mine : !f.mine)),
    [foods, q, category, owner],
  );
  const mineCount = foods.filter((f) => f.mine).length;

  function close() {
    setSheet(null);
    setError(undefined);
  }

  function run(fn: () => Promise<void>) {
    setError(undefined);
    startTransition(fn);
  }

  const sortFoods = (l: FoodView[]) => [...l].sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name, "es"));

  function create(values: FoodValues) {
    run(async () => {
      const r = await createFood(values, { refresh: true });
      if (!r.ok) return setError(r.error);
      setFoods((l) => sortFoods([...l, r.food]));
      setNotice(`«${r.food.name}» añadido a tus alimentos.`);
      close();
    });
  }

  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={primaryBtn} onClick={() => setSheet({ kind: "new" })}>
          Nuevo alimento
        </button>
        <p className="self-center text-sm text-muted-foreground">
          {mineCount === 1 ? "1 alimento tuyo" : `${formatFixed(mineCount)} alimentos tuyos`} ·{" "}
          {formatFixed(foods.length - mineCount)} base
        </p>
      </div>
      <div className="mt-3"><FormMessage message={notice} ok /></div>

      <label className="sr-only" htmlFor="foods-search">
        Buscar alimento
      </label>
      <input
        id="foods-search"
        type="search"
        className={cn(inputClass, "mt-3")}
        placeholder="Buscar alimento"
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setLimit(PAGE);
        }}
      />
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Mostrar">
        {(Object.keys(OWNER_LABEL) as Owner[]).map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={owner === o}
            onClick={() => {
              setOwner(o);
              setLimit(PAGE);
            }}
            className={cn(chipClass, owner === o && "border-food bg-food text-on-accent hover:bg-food")}
          >
            {OWNER_LABEL[o]}
          </button>
        ))}
      </div>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrar por categoría">
        {([null, ...FOOD_CATEGORIES] as const).map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={category === c}
            onClick={() => {
              setCategory(c);
              setLimit(PAGE);
            }}
            className={cn(chipClass, "shrink-0", category === c && "border-food bg-food text-on-accent hover:bg-food")}
          >
            {c ? FOOD_CATEGORY_LABEL[c] : "Todas"}
          </button>
        ))}
      </div>

      <p className="mt-3 mb-2 text-sm text-muted-foreground" aria-live="polite">
        {list.length === 1 ? "1 alimento" : `${formatFixed(list.length)} alimentos`} · valores por 100 g
      </p>
      {list.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
          {list.slice(0, limit).map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => {
                  setNotice(undefined);
                  setSheet(f.mine ? { kind: "edit", food: f } : { kind: "base", food: f });
                }}
                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2"
              >
                <span className="flex min-w-0 grow flex-col">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{f.name}</span>
                    {f.mine ? (
                      <span className="shrink-0 rounded-full bg-food/12 px-2 py-0.5 text-xs font-semibold text-food">Tuyo</span>
                    ) : null}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    P {formatFixed(f.protein, 1)} · H {formatFixed(f.carbs, 1)} · G {formatFixed(f.fat, 1)} g · {FOOD_CATEGORY_LABEL[f.category]}
                    {f.portion ? ` · ración ${formatFixed(f.portion)} g` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <b className="text-lg">{formatFixed(f.kcal)}</b>
                  <span className="block text-xs text-muted-foreground">kcal</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn(panelClass, "text-muted-foreground")}>Sin resultados. Créalo con «Nuevo alimento».</p>
      )}
      {list.length > limit ? (
        <button type="button" className={cn(ghostBtn, "mt-3")} onClick={() => setLimit((l) => l + PAGE)}>
          Mostrar más ({formatFixed(list.length - limit)})
        </button>
      ) : null}

      <Sheet
        open={sheet !== null}
        onClose={close}
        title={
          sheet?.kind === "new"
            ? "Nuevo alimento"
            : sheet?.kind === "edit"
              ? "Editar alimento"
              : sheet?.kind === "copy"
                ? "Duplicar y editar"
                : (sheet?.food.name ?? "Alimento")
        }
      >
        {sheet?.kind === "new" ? <FoodForm pending={pending} error={error} onSave={(v) => create(v)} onBack={close} /> : null}

        {sheet?.kind === "edit" ? (
          <FoodForm
            key={sheet.food.id}
            food={sheet.food}
            pending={pending}
            error={error}
            onBack={close}
            onSave={(values, updateEntries) =>
              run(async () => {
                const r = await updateFood(sheet.food.id, values, updateEntries);
                if (!r.ok) return setError(r.error);
                setFoods((l) => sortFoods(l.map((f) => (f.id === r.food.id ? r.food : f))));
                setNotice(
                  r.updated
                    ? `Alimento actualizado y ${r.updated === 1 ? "1 registro recalculado" : `${r.updated} registros recalculados`}.`
                    : "Alimento actualizado.",
                );
                close();
              })
            }
            onDelete={() =>
              run(async () => {
                const r = await deleteFood(sheet.food.id);
                if (!r.ok) return setError(r.error);
                setFoods((l) => l.filter((f) => f.id !== sheet.food.id));
                setNotice("Alimento eliminado. Lo que ya anotaste se conserva.");
                close();
              })
            }
          />
        ) : null}

        {sheet?.kind === "base" ? <BaseFood food={sheet.food} onCopy={() => setSheet({ kind: "copy", food: sheet.food })} /> : null}

        {sheet?.kind === "copy" ? (
          <>
            <p className="mb-3 rounded-xl bg-surface-2 p-3 text-sm text-muted-foreground">
              Se creará una copia en tus alimentos. El alimento base no cambia.
            </p>
            <FoodForm
              key={`copy-${sheet.food.id}`}
              preset={{ ...sheet.food, name: `${sheet.food.name} (mío)`.slice(0, 80) }}
              pending={pending}
              error={error}
              submitLabel="Guardar copia"
              onBack={() => setSheet({ kind: "base", food: sheet.food })}
              onSave={(v) => create(v)}
            />
          </>
        ) : null}
      </Sheet>
    </div>
  );
}

/** Ficha de un alimento base (solo lectura) con «Duplicar y editar». */
function BaseFood({ food, onCopy }: { food: FoodView; onCopy: () => void }) {
  const rows: [string, string][] = [
    ["Calorías", `${formatFixed(food.kcal)} kcal`],
    ["Proteína", `${formatFixed(food.protein, 1)} g`],
    ["Hidratos", `${formatFixed(food.carbs, 1)} g`],
    ["Grasa", `${formatFixed(food.fat, 1)} g`],
  ];
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Alimento base de Pulso · {FOOD_CATEGORY_LABEL[food.category]}
        {food.portion ? ` · ración ${formatFixed(food.portion)} g` : ""}
      </p>
      <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex min-h-11 items-center justify-between px-3">
            <dt className="text-muted-foreground">{k} (100 g)</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">Los alimentos base no se pueden editar. Haz una copia para ajustarla a tu gusto.</p>
      <button type="button" className={primaryBtn} onClick={onCopy}>
        Duplicar y editar
      </button>
    </div>
  );
}
