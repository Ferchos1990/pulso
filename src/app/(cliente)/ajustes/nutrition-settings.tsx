"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import { cn } from "@/lib/utils";
import {
  DEFAULT_GOAL_TYPE,
  GOAL_TYPE_LABEL,
  GOAL_TYPES,
  goalRuleText,
  MEAL_LABEL,
  MEALS,
  splitGoal,
  type Goals,
  type GoalType,
  type Meal,
} from "@/lib/logic/nutrition";
import { parseDecimal } from "@/lib/logic/training";
import { clearMealPlan, saveGoals, saveMealPlan, type ActionResult } from "../comida/actions";
import type { FoodView, PlanView } from "../comida/data";
import { filterFoods, macrosForGrams, normalizeName } from "@/lib/logic/nutrition";
import { MAX_OPTION_FOODS, MAX_OPTIONS, optionShortName, optionTotals, type PlanOption } from "@/lib/logic/meal-options";
import { formatFixed } from "@/lib/logic/training";
import { NumField, TextField } from "../comida/_components/fields";
import { chipClass, ghostBtn, inputClass, labelClass, primaryBtn } from "../comida/_components/ui";

const int = (v: string) => Math.round(parseDecimal(v));

/** Objetivo diario de kcal y macros. */
export function GoalsForm({
  goals,
  saveAction = saveGoals,
}: {
  goals: Goals;
  /** Acción alternativa (panel profesional: objetivos de un cliente). */
  saveAction?: (input: unknown) => Promise<ActionResult>;
}) {
  const [k, setK] = useState(String(goals.kcal));
  const [p, setP] = useState(String(goals.protein));
  const [c, setC] = useState(String(goals.carbs));
  const [f, setF] = useState(String(goals.fat));
  const [type, setType] = useState<GoalType>(goals.goalType ?? DEFAULT_GOAL_TYPE);
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(undefined);
        start(async () => {
          const r = await saveAction({ kcal: int(k), protein: int(p), carbs: int(c), fat: int(f), goalType: type });
          setMsg(r.ok ? { text: "Objetivos guardados.", ok: true } : { text: r.error, ok: false });
        });
      }}
    >
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[15px] font-semibold">Tipo de objetivo</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {GOAL_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={t === type}
              onClick={() => setType(t)}
              className={cn(chipClass, "px-2", t === type && "border-food bg-food text-on-accent hover:bg-food")}
            >
              {GOAL_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-ink">{goalRuleText(type).day}</p>
      </fieldset>
      <NumField label="Calorías al día (kcal)" value={k} onChange={setK} integer />
      <div className="grid grid-cols-3 gap-2">
        <NumField label="Proteína (g)" value={p} onChange={setP} integer />
        <NumField label="Hidratos (g)" value={c} onChange={setC} integer />
        <NumField label="Grasa (g)" value={f} onChange={setF} integer />
      </div>
      <FormMessage message={msg?.text} ok={msg?.ok} />
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending ? "Guardando…" : "Guardar objetivos"}
      </button>
    </form>
  );
}

type MealForm = {
  kcal: string;
  protein: string;
  proteinMin: string;
  carbs: string;
  fat: string;
  items: string;
  note: string;
  options: PlanOption[];
};

function initialMeal(m: Meal, goals: Goals, plan: PlanView | null): MealForm {
  const p = plan?.meals[m];
  const t = p && p.kcal ? p : splitGoal(m, goals);
  return {
    kcal: String(t.kcal),
    protein: String(t.protein),
    proteinMin: String(t.proteinMin),
    carbs: String(t.carbs),
    fat: String(t.fat),
    items: (p?.items ?? []).join("\n"),
    note: p?.note ?? "",
    options: p?.options ?? [],
  };
}

/** Plan por comidas: objetivo de cada toma, mínimo de proteína, opciones y notas. */
export function MealPlanEditor({
  goals,
  plan,
  saveAction = saveMealPlan,
  clearAction = clearMealPlan,
  forPro = false,
  foods = [],
}: {
  goals: Goals;
  plan: PlanView | null;
  /** Catálogo para las opciones de cada toma (base y alimentos propios del cliente). */
  foods?: FoodView[];
  /** Acciones alternativas (panel profesional: plan de un cliente). */
  saveAction?: (input: unknown) => Promise<ActionResult>;
  clearAction?: () => Promise<ActionResult>;
  /** Textos para el profesional (en tercera persona). */
  forPro?: boolean;
}) {
  const [name, setName] = useState(plan?.name ?? "");
  const [meals, setMeals] = useState<Record<Meal, MealForm>>(
    () => Object.fromEntries(MEALS.map((m) => [m, initialMeal(m, goals, plan)])) as Record<Meal, MealForm>,
  );
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, start] = useTransition();

  const set = (m: Meal, key: keyof MealForm) => (v: string) => setMeals((s) => ({ ...s, [m]: { ...s[m], [key]: v } }));

  function split() {
    setMeals((s) =>
      Object.fromEntries(
        MEALS.map((m) => {
          const t = splitGoal(m, goals);
          return [
            m,
            {
              ...s[m],
              kcal: String(t.kcal),
              protein: String(t.protein),
              proteinMin: String(t.proteinMin),
              carbs: String(t.carbs),
              fat: String(t.fat),
            },
          ];
        }),
      ) as Record<Meal, MealForm>,
    );
    setMsg({ text: "Objetivo diario repartido. Pulsa «Guardar plan» para aplicarlo.", ok: true });
  }

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(undefined);
        for (const m of MEALS) {
          if (!int(meals[m].kcal)) {
            setMsg({ text: `Indica las kcal de ${MEAL_LABEL[m].toLowerCase()}.`, ok: false });
            return;
          }
        }
        start(async () => {
          const r = await saveAction({
            name,
            meals: Object.fromEntries(
              MEALS.map((m) => {
                const x = meals[m];
                return [
                  m,
                  {
                    kcal: int(x.kcal),
                    protein: int(x.protein),
                    proteinMin: int(x.proteinMin),
                    carbs: int(x.carbs),
                    fat: int(x.fat),
                    items: x.items.split("\n").map((i) => i.trim()).filter(Boolean),
                    note: x.note,
                    options: x.options
                      .map((o) => ({ ...o, foods: o.foods.filter((f) => f.grams > 0) }))
                      .filter((o) => o.foods.length),
                  },
                ];
              }),
            ),
          });
          setMsg(r.ok ? { text: "Plan guardado.", ok: true } : { text: r.error, ok: false });
        });
      }}
    >
      <p className="text-[15px] text-muted-foreground">
        {forPro
          ? "Fija el objetivo de cada toma y lo que incluye. Si no hay plan, se reparte su objetivo diario (20 % desayuno · 40 % comida · 40 % cena)."
          : "Fija el objetivo de cada toma y, si quieres, lo que incluye según tu plan. Si no guardas un plan, se reparte tu objetivo diario (20 % desayuno · 40 % comida · 40 % cena)."}
      </p>
      {plan?.assignedBy ? (
        <span className="self-start rounded-full bg-food/12 px-2.5 py-0.5 text-sm font-semibold text-food">
          Plan de {plan.assignedBy}
        </span>
      ) : null}
      <TextField
        label="Nombre del plan (opcional)"
        value={name}
        onChange={setName}
        maxLength={60}
        placeholder={forPro ? "Por ejemplo, plan de definición" : "Por ejemplo, plan de mi nutricionista"}
      />
      {MEALS.map((m) => (
        <fieldset key={m} className="flex flex-col gap-2.5 rounded-xl border border-line p-3">
          <legend className="px-1 font-bold">{MEAL_LABEL[m]}</legend>
          <div className="grid grid-cols-3 gap-2">
            <NumField label="kcal" value={meals[m].kcal} onChange={set(m, "kcal")} integer />
            <NumField label="Proteína (g)" value={meals[m].protein} onChange={set(m, "protein")} integer />
            <NumField label="Mín. proteína" value={meals[m].proteinMin} onChange={set(m, "proteinMin")} integer />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumField label="Hidratos (g)" value={meals[m].carbs} onChange={set(m, "carbs")} integer />
            <NumField label="Grasa (g)" value={meals[m].fat} onChange={set(m, "fat")} integer />
          </div>
          <OptionsEditor
            meal={m}
            options={meals[m].options}
            foods={foods}
            onChange={(options) => setMeals((s) => ({ ...s, [m]: { ...s[m], options } }))}
          />
          <div className={labelClass}>
            <label htmlFor={`plan-items-${m}`}>Otras indicaciones (texto libre, una por línea)</label>
            <textarea
              id={`plan-items-${m}`}
              className={`${inputClass} h-24 py-2`}
              value={meals[m].items}
              onChange={(e) => set(m, "items")(e.target.value)}
            />
          </div>
          <TextField label="Notas" value={meals[m].note} onChange={set(m, "note")} maxLength={500} />
        </fieldset>
      ))}
      <FormMessage message={msg?.text} ok={msg?.ok} />
      <button type="button" className={ghostBtn} onClick={split} disabled={pending}>
        {forPro ? "Repartir su objetivo 20/40/40" : "Repartir mi objetivo 20/40/40"}
      </button>
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending ? "Guardando…" : "Guardar plan"}
      </button>
      {plan ? (
        <button type="button" className={`${ghostBtn} text-warn`} onClick={() => setConfirmClear(true)} disabled={pending}>
          Quitar plan y usar el reparto automático
        </button>
      ) : null}
      <ConfirmSheet
        open={confirmClear}
        title="¿Quitar el plan por comidas?"
        description={`Cada toma volverá a calcularse repartiendo ${forPro ? "su" : "tu"} objetivo diario 20/40/40.`}
        confirmLabel="Quitar plan"
        pending={pending}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() =>
          start(async () => {
            const r = await clearAction();
            setConfirmClear(false);
            if (!r.ok) return setMsg({ text: r.error, ok: false });
            setMsg({ text: "Plan quitado. Se usa el reparto automático.", ok: true });
            setName("");
            setMeals(Object.fromEntries(MEALS.map((m) => [m, initialMeal(m, goals, null)])) as Record<Meal, MealForm>);
          })
        }
      />
    </form>
  );
}

/**
 * Opciones de una toma (tanda 4): cada una con sus alimentos y cantidades. En Comida, un toque
 * anota la opción entera. Los valores se calculan con el catálogo y el servidor los recalcula.
 */
function OptionsEditor({
  meal,
  options,
  foods,
  onChange,
}: {
  meal: Meal;
  options: PlanOption[];
  foods: FoodView[];
  onChange: (options: PlanOption[]) => void;
}) {
  const [adding, setAdding] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const results = adding === null ? [] : filterFoods(foods, normalizeName(q), null).slice(0, 8);
  const update = (i: number, o: PlanOption) => onChange(options.map((x, j) => (j === i ? o : x)));
  const byId = new Map(foods.map((f) => [f.id, f]));

  function setGrams(i: number, k: number, raw: string) {
    const o = options[i]!;
    const g = parseDecimal(raw);
    const f = o.foods[k]!;
    const food = f.foodId ? byId.get(f.foodId) : undefined;
    const per = food ?? (f.grams ? { kcal: (f.kcal / f.grams) * 100, protein: (f.protein / f.grams) * 100, carbs: (f.carbs / f.grams) * 100, fat: (f.fat / f.grams) * 100 } : null);
    const v = per ? macrosForGrams(per, g) : { kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat };
    update(i, { ...o, foods: o.foods.map((x, j) => (j === k ? { ...x, grams: g, ...v } : x)) });
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <b className="text-[15px]">Opciones</b>
        <p className="text-sm text-muted-foreground">
          Combinaciones de alimentos con cantidades. En Comida aparecerá un botón por opción para anotarla entera con un toque.
        </p>
      </div>
      {options.map((o, i) => {
        const t = optionTotals(o);
        return (
          <div key={i} className="flex flex-col gap-2 rounded-xl bg-surface-2 p-2.5">
            <div className="flex items-end gap-2">
              <label className={`${labelClass} grow`}>
                Nombre (opcional)
                <input
                  className={inputClass}
                  value={o.name}
                  maxLength={60}
                  placeholder={optionShortName(i, { name: "" })}
                  onChange={(e) => update(i, { ...o, name: e.target.value })}
                />
              </label>
              <button
                type="button"
                className={`${ghostBtn} px-3 text-warn`}
                onClick={() => onChange(options.filter((_, j) => j !== i))}
                aria-label={`Quitar ${optionShortName(i, o)} de ${MEAL_LABEL[meal].toLowerCase()}`}
              >
                Quitar
              </button>
            </div>
            {o.foods.length ? (
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {o.foods.map((f, k) => (
                  <li key={k} className="flex items-center gap-2 px-2 py-1.5">
                    <span className="min-w-0 grow">
                      <span className="block truncate font-semibold">{f.name}</span>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {formatFixed(f.kcal)} kcal · P {formatFixed(f.protein, 1)} g
                      </span>
                    </span>
                    <label className="sr-only" htmlFor={`opt-${meal}-${i}-${k}`}>
                      Gramos de {f.name}
                    </label>
                    <input
                      id={`opt-${meal}-${i}-${k}`}
                      inputMode="decimal"
                      className={`${inputClass} w-20 text-right`}
                      value={f.grams ? String(f.grams).replace(".", ",") : ""}
                      onChange={(e) => setGrams(i, k, e.target.value)}
                    />
                    <span className="text-sm text-muted-foreground">g</span>
                    <button
                      type="button"
                      aria-label={`Quitar ${f.name}`}
                      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-xl text-muted-foreground hover:bg-surface-2"
                      onClick={() => update(i, { ...o, foods: o.foods.filter((_, j) => j !== k) })}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-sm text-muted-foreground tabular-nums">
              Total: {formatFixed(t.kcal)} kcal · P {formatFixed(t.protein)} · H {formatFixed(t.carbs)} · G {formatFixed(t.fat)} g
            </p>
            {adding === i ? (
              <div className="flex flex-col gap-1.5">
                <label className={labelClass}>
                  Buscar alimento
                  <input className={inputClass} type="search" autoComplete="off" autoFocus value={q} onChange={(e) => setQ(e.target.value)} />
                </label>
                {results.length ? (
                  <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                    {results.map((food) => (
                      <li key={food.id}>
                        <button
                          type="button"
                          className="flex min-h-11 w-full flex-col px-3 py-1.5 text-left hover:bg-surface-2"
                          onClick={() => {
                            const g = food.portion || 100;
                            update(i, {
                              ...o,
                              foods: [...o.foods, { foodId: food.id, name: food.name, grams: g, ...macrosForGrams(food, g) }].slice(0, MAX_OPTION_FOODS),
                            });
                            setQ("");
                            setAdding(null);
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
                <button type="button" className={ghostBtn} onClick={() => setAdding(null)}>
                  Cancelar
                </button>
              </div>
            ) : o.foods.length < MAX_OPTION_FOODS ? (
              <button
                type="button"
                className="inline-flex min-h-11 items-center self-start font-semibold text-food underline-offset-4 hover:underline"
                onClick={() => {
                  setQ("");
                  setAdding(i);
                }}
              >
                + Añadir alimento
              </button>
            ) : null}
          </div>
        );
      })}
      {options.length < MAX_OPTIONS ? (
        <button
          type="button"
          className={ghostBtn}
          onClick={() => {
            onChange([...options, { name: "", foods: [] }]);
            setQ("");
            setAdding(options.length);
          }}
        >
          + Añadir opción a {MEAL_LABEL[meal].toLowerCase()}
        </button>
      ) : null}
    </div>
  );
}
