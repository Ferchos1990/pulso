"use client";

import { useMemo, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import {
  filterFoods,
  FOOD_CATEGORIES,
  FOOD_CATEGORY_LABEL,
  isFoodCategory,
  macrosForGrams,
  MEAL_LABEL,
  MEALS,
  normalizeName,
  type FoodCategory,
  type Meal,
} from "@/lib/logic/nutrition";
import { tempId } from "@/lib/logic/optimistic";
import type { EntryChange } from "./day-state";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { addFoodEntry, countFoodUses, createFood, deleteFood, lookupBarcode, quickAdd, updateFood } from "../actions";
import { BarcodeScanner } from "./barcode-scanner";
import type { FoodView } from "../data";
import { NumField, numText, TextField } from "./fields";
import { chipClass, dangerBtn, ghostBtn, inputClass, labelClass, primaryBtn } from "./ui";

type Tab = "buscar" | "rapido" | "nuevo";
type Scanned = { barcode: string; name: string; kcal: number; protein: number; carbs: number; fat: number; portion: number | null };
type Step =
  | { kind: "list" }
  | { kind: "amount"; food: FoodView }
  | { kind: "edit"; food: FoodView }
  | { kind: "scan" }
  | { kind: "scanned"; product: Scanned };

const GRAM_CHIPS = [30, 50, 100, 150, 200, 250];
const lower = (m: Meal) => MEAL_LABEL[m].toLowerCase();

/** Contenido de la hoja «Añadir a…»: buscador, cantidad, añadido rápido y alimentos propios. */
export function FoodPicker({
  day,
  initialMeal,
  initialFoods,
  recentIds,
  onDone,
  onMealChange,
  onOptimistic,
}: {
  day: string;
  /** Guardado optimista (DayProvider): la entrada aparece al instante y se guarda detrás. */
  onOptimistic: (change: EntryChange, save: () => Promise<{ ok: true } | { ok: false; error: string }>) => void;
  initialMeal: Meal;
  initialFoods: FoodView[];
  recentIds: string[];
  onDone: () => void;
  onMealChange: (m: Meal) => void;
}) {
  const [meal, setMealState] = useState<Meal>(initialMeal);
  const [tab, setTab] = useState<Tab>("buscar");
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState(initialFoods);
  const [step, setStep] = useState<Step>({ kind: "list" });
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, startTransition] = useTransition();

  const setMeal = (m: Meal) => {
    setMealState(m);
    onMealChange(m);
  };

  function run(fn: () => Promise<void>) {
    setError(undefined);
    startTransition(fn);
  }

  if (step.kind === "amount") {
    return (
      <AmountStep
        food={step.food}
        meal={meal}
        pending={pending}
        error={error}
        onBack={() => {
          setError(undefined);
          setStep({ kind: "list" });
        }}
        onAdd={(grams) => {
          const food = step.food;
          const m = macrosForGrams(food, grams);
          onOptimistic(
            { t: "add", entry: { id: tempId(), meal, name: food.name, foodId: food.id, grams, ...m } },
            () => addFoodEntry({ day, meal, foodId: food.id, grams }),
          );
          onDone();
        }}
      />
    );
  }

  if (step.kind === "edit") {
    return (
      <FoodForm
        key={step.food.id}
        food={step.food}
        pending={pending}
        error={error}
        onBack={() => {
          setError(undefined);
          setStep({ kind: "list" });
        }}
        onSave={(values, updateEntries) =>
          run(async () => {
            const r = await updateFood(step.food.id, values, updateEntries);
            if (!r.ok) return setError(r.error);
            setFoods((list) => list.map((f) => (f.id === r.food.id ? r.food : f)));
            setNotice(
              r.updated
                ? `Alimento actualizado y ${r.updated === 1 ? "1 registro recalculado" : `${r.updated} registros recalculados`}.`
                : "Alimento actualizado.",
            );
            setStep({ kind: "list" });
          })
        }
        onDelete={() =>
          run(async () => {
            const r = await deleteFood(step.food.id);
            if (!r.ok) return setError(r.error);
            setFoods((list) => list.filter((f) => f.id !== step.food.id));
            setNotice("Alimento eliminado. Lo que ya anotaste se conserva.");
            setStep({ kind: "list" });
          })
        }
      />
    );
  }

  if (step.kind === "scan") {
    return (
      <>
        <BarcodeScanner
          busy={pending}
          onCancel={() => setStep({ kind: "list" })}
          onCode={(code) =>
            run(async () => {
              let r: Awaited<ReturnType<typeof lookupBarcode>>;
              try {
                r = await lookupBarcode(code);
              } catch {
                r = { ok: false, error: "Sin conexión: no podemos buscar el producto ahora." };
              }
              if (!r.ok) {
                setNotice(undefined);
                setTab("nuevo");
                setStep({ kind: "list" });
                return setError(`${r.error} (código ${code})`);
              }
              if (r.source === "mine") {
                setNotice(undefined);
                return setStep({ kind: "amount", food: r.food });
              }
              setStep({ kind: "scanned", product: r.product });
            })
          }
        />
        <FormMessage message={error} />
      </>
    );
  }

  if (step.kind === "scanned") {
    const pr = step.product;
    return (
      <div className="flex flex-col gap-3">
        <p className="rounded-xl bg-food/10 p-3 text-[15px]">
          Hemos encontrado <b>{pr.name}</b>. Revisa los valores por 100 g antes de guardarlo como alimento tuyo.
          <span className="mt-1 block text-sm text-muted-foreground">
            Datos de Open Food Facts (base de datos abierta, licencia ODbL): pueden tener errores; compáralos con la etiqueta.
          </span>
        </p>
        <FoodForm
          key={pr.barcode}
          preset={{ ...pr, category: "other" }}
          pending={pending}
          error={error}
          onBack={() => {
            setError(undefined);
            setStep({ kind: "scan" });
          }}
          onSave={(values) =>
            run(async () => {
              const r = await createFood({ ...values, barcode: pr.barcode });
              if (!r.ok) return setError(r.error);
              setFoods((list) => [r.food, ...list]);
              setStep({ kind: "amount", food: r.food });
            })
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Toma">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === meal}
            onClick={() => setMeal(m)}
            className={cn(chipClass, m === meal && "border-food bg-food text-on-accent hover:bg-food")}
          >
            {MEAL_LABEL[m]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Forma de añadir">
        {(
          [
            ["buscar", "Buscar"],
            ["rapido", "Añadir rápido"],
            ["nuevo", "Nuevo alimento"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k);
              setError(undefined);
              setNotice(undefined);
            }}
            className={cn(chipClass, tab === k && "border-ink bg-ink text-surface hover:bg-ink")}
          >
            {l}
          </button>
        ))}
      </div>

      <FormMessage message={notice} ok />

      {tab === "buscar" ? (
        <button
          type="button"
          className={cn(ghostBtn, "gap-2")}
          onClick={() => {
            setError(undefined);
            setNotice(undefined);
            setStep({ kind: "scan" });
          }}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8" />
          </svg>
          Escanear código de barras
        </button>
      ) : null}

      {tab === "buscar" ? (
        <FoodSearch
          q={q}
          setQ={setQ}
          foods={foods}
          recentIds={recentIds}
          onPick={(food) => {
            setNotice(undefined);
            setStep({ kind: "amount", food });
          }}
          onEdit={(food) => {
            setNotice(undefined);
            setStep({ kind: "edit", food });
          }}
        />
      ) : tab === "rapido" ? (
        <QuickAdd
          meal={meal}
          pending={pending}
          error={error}
          onSubmit={(values) => {
            onOptimistic(
              { t: "add", entry: { id: tempId(), meal, foodId: null, grams: 0, ...values } },
              () => quickAdd({ day, meal, ...values }),
            );
            onDone();
          }}
        />
      ) : (
        <FoodForm
          initialName={q}
          pending={pending}
          error={error}
          onSave={(values) =>
            run(async () => {
              const r = await createFood(values);
              if (!r.ok) return setError(r.error);
              setFoods((list) => [r.food, ...list]);
              setTab("buscar");
              setStep({ kind: "amount", food: r.food });
            })
          }
        />
      )}
    </div>
  );
}

function FoodSearch({
  q,
  setQ,
  foods,
  recentIds,
  onPick,
  onEdit,
}: {
  q: string;
  setQ: (q: string) => void;
  foods: FoodView[];
  recentIds: string[];
  onPick: (f: FoodView) => void;
  onEdit: (f: FoodView) => void;
}) {
  const nq = normalizeName(q);
  const [category, setCategory] = useState<FoodCategory | null>(null);
  const { recent, list } = useMemo(() => {
    const byId = new Map(foods.map((f) => [f.id, f]));
    const recent = nq || category ? [] : recentIds.map((id) => byId.get(id)).filter((f): f is FoodView => !!f);
    const recentSet = new Set(recent.map((f) => f.id));
    const list = filterFoods(foods, nq, category).filter((f) => !recentSet.has(f.id)).slice(0, 80);
    return { recent, list };
  }, [foods, recentIds, nq, category]);

  return (
    <div>
      <label className="sr-only" htmlFor="food-search">
        Buscar alimento
      </label>
      <input
        id="food-search"
        type="search"
        className={inputClass}
        placeholder="Buscar alimento"
        autoComplete="off"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrar por categoría">
        {([null, ...FOOD_CATEGORIES] as const).map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={cn(chipClass, "shrink-0", category === c && "border-food bg-food text-on-accent hover:bg-food")}
          >
            {c ? FOOD_CATEGORY_LABEL[c] : "Todas"}
          </button>
        ))}
      </div>
      {recent.length ? (
        <>
          <h3 className="mt-4 mb-2 font-semibold">Recientes</h3>
          <FoodList foods={recent} onPick={onPick} onEdit={onEdit} />
        </>
      ) : null}
      <h3 className="mt-4 mb-2 font-semibold">{nq ? "Resultados" : category ? FOOD_CATEGORY_LABEL[category] : "Alimentos"}</h3>
      {list.length ? (
        <FoodList foods={list} onPick={onPick} onEdit={onEdit} />
      ) : (
        <p className="rounded-xl bg-surface-2 p-3 text-muted-foreground">Sin resultados. Créalo en «Nuevo alimento».</p>
      )}
    </div>
  );
}

function FoodList({ foods, onPick, onEdit }: { foods: FoodView[]; onPick: (f: FoodView) => void; onEdit: (f: FoodView) => void }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
      {foods.map((f) => (
        <li key={f.id} className="flex items-stretch">
          <button type="button" onClick={() => onPick(f)} className="flex min-h-14 min-w-0 grow flex-col justify-center px-3 py-2 text-left hover:bg-surface-2">
            <span className="font-semibold">{f.name}</span>
            <span className="text-sm text-muted-foreground">
              {formatFixed(f.kcal)} kcal · P {formatFixed(f.protein, 1)} · H {formatFixed(f.carbs, 1)} · G {formatFixed(f.fat, 1)} por 100 g
              {f.portion ? ` · ración ${formatFixed(f.portion)} g` : ""}
              {f.mine ? " · tuyo" : ""}
            </span>
          </button>
          {f.mine ? (
            <button
              type="button"
              onClick={() => onEdit(f)}
              aria-label={`Editar ${f.name}`}
              className="flex w-12 shrink-0 items-center justify-center border-l border-line hover:bg-surface-2"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function AmountStep({
  food,
  meal,
  pending,
  error,
  onBack,
  onAdd,
}: {
  food: FoodView;
  meal: Meal;
  pending: boolean;
  error?: string;
  onBack: () => void;
  onAdd: (grams: number) => void;
}) {
  const [grams, setGrams] = useState(numText(food.portion || 100));
  const g = parseDecimal(grams);
  const v = macrosForGrams(food, g);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-bold">{food.name}</p>
      <NumField label="Cantidad (g o ml)" value={grams} onChange={setGrams} />
      <div className="flex flex-wrap gap-1.5">
        {food.portion ? (
          <button type="button" className={chipClass} onClick={() => setGrams(numText(food.portion))}>
            1 ración ({formatFixed(food.portion)})
          </button>
        ) : null}
        {GRAM_CHIPS.map((n) => (
          <button key={n} type="button" className={chipClass} onClick={() => setGrams(String(n))}>
            {n}
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-surface-2 p-3" aria-live="polite">
        <div className="flex items-baseline justify-between">
          <span className="font-heading text-[44px] leading-none font-bold tabular-nums">{formatFixed(v.kcal)}</span>
          <span className="text-muted-foreground">kcal</span>
        </div>
        <div className="mt-1 text-sm text-muted-foreground">
          Proteína {formatFixed(v.protein, 1)} g · Hidratos {formatFixed(v.carbs, 1)} g · Grasa {formatFixed(v.fat, 1)} g
        </div>
      </div>
      <FormMessage message={error} />
      <button type="button" className={primaryBtn} disabled={pending} onClick={() => onAdd(g)}>
        {pending ? "Añadiendo…" : `Añadir a ${lower(meal)}`}
      </button>
      <button type="button" className={ghostBtn} disabled={pending} onClick={onBack}>
        Volver
      </button>
    </div>
  );
}

function QuickAdd({
  meal,
  pending,
  error,
  onSubmit,
}: {
  meal: Meal;
  pending: boolean;
  error?: string;
  onSubmit: (v: { name: string; kcal: number; protein: number; carbs: number; fat: number }) => void;
}) {
  const [name, setName] = useState("");
  const [k, setK] = useState("");
  const [p, setP] = useState("");
  const [c, setC] = useState("");
  const [f, setF] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ name, kcal: parseDecimal(k), protein: parseDecimal(p), carbs: parseDecimal(c), fat: parseDecimal(f) });
      }}
    >
      <TextField label="Nombre" value={name} onChange={setName} placeholder="Por ejemplo, menú del día" />
      <NumField label="Calorías (kcal)" value={k} onChange={setK} />
      <div className="grid grid-cols-3 gap-2">
        <NumField label="Proteína (g)" value={p} onChange={setP} />
        <NumField label="Hidratos (g)" value={c} onChange={setC} />
        <NumField label="Grasa (g)" value={f} onChange={setF} />
      </div>
      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending ? "Añadiendo…" : `Añadir a ${lower(meal)}`}
      </button>
    </form>
  );
}

export type FoodValues = {
  name: string;
  base: number;
  portion: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  category: FoodCategory;
};

/** Crear o editar un alimento propio. */
export function FoodForm({
  food,
  preset,
  initialName = "",
  pending,
  error,
  onSave,
  onBack,
  onDelete,
  submitLabel,
}: {
  food?: FoodView;
  /** Texto del botón de guardar (por defecto «Guardar alimento» o «Guardar cambios»). */
  submitLabel?: string;
  /** Valores por 100 g para revisar (producto escaneado). */
  preset?: { name: string; kcal: number; protein: number; carbs: number; fat: number; portion: number | null; category: FoodCategory };
  initialName?: string;
  pending: boolean;
  error?: string;
  onSave: (v: FoodValues, updateEntries: boolean) => void;
  onBack?: () => void;
  onDelete?: () => void;
}) {
  const src = food ?? preset;
  const [name, setName] = useState(src?.name ?? initialName);
  const [base, setBase] = useState("100");
  const [k, setK] = useState(numText(src?.kcal));
  const [portion, setPortion] = useState(src?.portion ? numText(src.portion) : "");
  const [p, setP] = useState(numText(src?.protein));
  const [c, setC] = useState(numText(src?.carbs));
  const [f, setF] = useState(numText(src?.fat));
  const [category, setCategory] = useState<FoodCategory>(src?.category ?? "other");
  const [updateEntries, setUpdateEntries] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** Registros que usan el alimento (se consulta al pedir borrarlo); null mientras se cuenta. */
  const [uses, setUses] = useState<number | null>(null);
  const [counting, startCounting] = useTransition();

  function askDelete() {
    setConfirmDelete(true);
    setUses(null);
    if (!food) return;
    startCounting(async () => {
      const r = await countFoodUses(food.id);
      setUses(r.ok ? r.count : null);
    });
  }

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          {
            name,
            base: parseDecimal(base),
            portion: parseDecimal(portion),
            kcal: parseDecimal(k),
            protein: parseDecimal(p),
            carbs: parseDecimal(c),
            fat: parseDecimal(f),
            category,
          },
          updateEntries,
        );
      }}
    >
      {food ? <p className="text-lg font-bold">Editar alimento</p> : null}
      <p className="text-sm text-muted-foreground">
        Indica para qué cantidad son los valores: 100 si los copias de la etiqueta, o lo que tomas de una vez (por
        ejemplo, 250 para una taza).
      </p>
      <TextField label="Nombre" value={name} onChange={setName} />
      <div className={labelClass}>
        <label htmlFor="food-category">Categoría</label>
        <select
          id="food-category"
          className={inputClass}
          value={category}
          onChange={(e) => setCategory(isFoodCategory(e.target.value) ? e.target.value : "other")}
        >
          {FOOD_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {FOOD_CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumField label="Valores para (g o ml)" value={base} onChange={setBase} />
        <NumField label="Calorías (kcal)" value={k} onChange={setK} />
      </div>
      <NumField label="Ración habitual (g o ml)" value={portion} onChange={setPortion} placeholder="Opcional" />
      <div className="grid grid-cols-3 gap-2">
        <NumField label="Proteína (g)" value={p} onChange={setP} />
        <NumField label="Hidratos (g)" value={c} onChange={setC} />
        <NumField label="Grasa (g)" value={f} onChange={setF} />
      </div>
      {food ? (
        <label className="flex min-h-11 items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="size-5 accent-food"
            checked={updateEntries}
            onChange={(e) => setUpdateEntries(e.target.checked)}
          />
          Actualizar también los registros donde ya lo usaste
        </label>
      ) : null}
      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending ? "Guardando…" : (submitLabel ?? (food ? "Guardar cambios" : "Guardar alimento"))}
      </button>
      {onBack ? (
        <button type="button" className={ghostBtn} disabled={pending} onClick={onBack}>
          Volver
        </button>
      ) : null}
      {onDelete ? (
        confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3">
            <p className="text-[15px]">¿Eliminar «{food?.name}» de tus alimentos?</p>
            <p className="text-[15px]" aria-live="polite">
              {counting
                ? "Comprobando dónde lo has usado…"
                : uses
                  ? `Lo usan ${uses === 1 ? "1 registro" : `${formatFixed(uses)} registros`} de tus comidas. Se conservarán tal cual, con sus kcal y macros; solo dejarán de estar enlazados a este alimento.`
                  : uses === 0
                    ? "No lo has usado en ninguna comida."
                    : "Lo que ya anotaste se conserva."}
            </p>
            <button type="button" className={dangerBtn} disabled={pending || counting} onClick={onDelete}>
              {pending ? "Un momento…" : "Eliminar"}
            </button>
            <button type="button" className={ghostBtn} disabled={pending} onClick={() => setConfirmDelete(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" className={cn(ghostBtn, "text-warn")} onClick={askDelete}>
            Eliminar alimento
          </button>
        )
      ) : null}
    </form>
  );
}
