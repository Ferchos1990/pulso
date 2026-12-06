"use client";

import Link from "next/link";
import { useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import {
  MARK_LABEL,
  adjustedMeals,
  adjustedRuleText,
  GOAL_TYPE_LABEL,
  goalRuleText,
  goalTypeOf,
  KCAL_RANGES,
  kcalBand,
  MARKS,
  MEAL_LABEL,
  MEALS,
  macrosForGrams,
  per100FromEntry,
  type AdjustedTarget,
  type DayEval,
  type EntryMeal,
  type GoalType,
  type Mark,
  type Meal,
} from "@/lib/logic/nutrition";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { deleteEntry, logPlanOption, repeatYesterday, setMealMark, updateEntry } from "../actions";
import { optionLabel, optionShortName, optionTotals, type PlanOption } from "@/lib/logic/meal-options";
import { tempId } from "@/lib/logic/optimistic";
import { useDay } from "./day-state";
import { MacroBars } from "./day-totals";
import type { EntryView, FoodView, PlanView } from "../data";
import { NumField, numText, TextField } from "./fields";
import { FoodPicker } from "./food-picker";
import { PrepMeal } from "./prep-meal";
import type { PrepSlot } from "@/lib/logic/meal-prep";
import { chipClass, dangerBtn, ghostBtn, inputClass, labelClass, MEAL_STATUS_LABEL, mealStatusColor, panelClass, primaryBtn } from "./ui";

type SheetState =
  | { kind: "picker"; meal: Meal }
  | { kind: "entry"; entry: EntryView }
  | { kind: "plan"; meal: Meal }
  | null;

const MARK_ACTIVE: Record<Mark, string> = {
  ok: "border-food bg-food text-on-accent hover:bg-food",
  fast: "border-food bg-food text-on-accent hover:bg-food",
  no: "border-warn bg-warn text-on-accent hover:bg-warn",
};

/** Las tres tomas del día con lo anotado, su veredicto y la marca manual. */
export function MealsSection({
  day,
  plan,
  foods,
  recentIds,
  defaultMeal,
  yesterday = [],
  prepSlots = [],
}: {
  /** Meal prep planificado para este día (tanda 7). */
  prepSlots?: PrepSlot[];
  day: string;
  plan: PlanView | null;
  foods: FoodView[];
  recentIds: string[];
  defaultMeal: Meal;
  /** Lo anotado el día anterior (para «Repetir lo de ayer»). */
  yesterday?: EntryView[];
}) {
  const [sheet, setSheet] = useState<SheetState>(null);
  const [pickerMeal, setPickerMeal] = useState<Meal>(defaultMeal);
  const { entries, evalDay, goals, adjusted, error, run } = useDay();
  const adjMeals = adjusted ? adjustedMeals(adjusted, evalDay).meals : {};

  const hasSnack = entries.some((e) => e.meal === "snack");
  const cards: EntryMeal[] = hasSnack ? [...MEALS, "snack"] : [...MEALS];

  function toggleMark(meal: Meal, mark: Mark, current: Mark | null) {
    const status = current === mark ? null : mark;
    run({ t: "mark", meal, mark: status }, () => setMealMark({ day, meal, status }));
  }

  return (
    <>
      <FormMessage message={error} />
      {cards.map((m) => {
        const list = entries.filter((e) => e.meal === m);
        const kcal = list.reduce((a, e) => a + e.kcal, 0);
        return (
          <section key={m} aria-labelledby={`meal-${m}`} className={cn(panelClass, "mt-3")}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 id={`meal-${m}`} className="font-heading text-[24px] font-bold">
                {MEAL_LABEL[m]}
              </h2>
              <span className="text-lg text-muted-foreground tabular-nums">{formatFixed(kcal)} kcal</span>
            </div>

            {m === "snack" ? (
              <p className="mt-1 text-sm text-muted-foreground">La merienda ya no forma parte de las tomas.</p>
            ) : (
              <MealVerdict
                ev={evalDay.meals[m]}
                pendingMark={null}
                onMark={(mark) => toggleMark(m, mark, evalDay.meals[m].mark)}
                onPlan={() => setSheet({ kind: "plan", meal: m })}
                meal={m}
                goalType={goalTypeOf(goals)}
                adjustedKcal={adjMeals[m] ?? null}
              />
            )}

            {m !== "snack" && prepSlots.some((p) => p.meal === m) ? (
              <PrepMeal
                key={`${prepSlots.find((p) => p.meal === m)!.id}:${prepSlots.find((p) => p.meal === m)!.status}`}
                slot={prepSlots.find((p) => p.meal === m)!}
                onOther={() => {
                  setPickerMeal(m);
                  setSheet({ kind: "picker", meal: m });
                }}
              />
            ) : null}

            {list.length ? (
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
                {list.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setSheet({ kind: "entry", entry: e })}
                      disabled={e.pending}
                      aria-busy={e.pending || undefined}
                      className={cn(
                        "flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2",
                        e.pending && "opacity-60",
                      )}
                    >
                      <span className="flex min-w-0 grow flex-col">
                        <span className="truncate font-semibold">{e.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {e.grams ? `${formatFixed(e.grams)} g · ` : ""}P {formatFixed(e.protein)} · H {formatFixed(e.carbs)} · G{" "}
                          {formatFixed(e.fat)}
                        </span>
                      </span>
                      <span className="text-lg tabular-nums">{formatFixed(e.kcal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {m !== "snack" ? (
              <QuickRow
                meal={m}
                options={plan?.meals[m]?.options ?? []}
                yesterday={yesterday.filter((e) => e.meal === m)}
                onOption={(i) => {
                  const o = plan!.meals[m]!.options[i]!;
                  run(
                    { t: "addMany", entries: o.foods.map((f) => ({ id: tempId(), meal: m, name: f.name, foodId: f.foodId, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })) },
                    () => logPlanOption({ day, meal: m, index: i }),
                  );
                }}
                onRepeat={(list) =>
                  run(
                    { t: "addMany", entries: list.map((e) => ({ ...e, id: tempId(), pending: undefined })) },
                    () => repeatYesterday({ day, meal: m }),
                  )
                }
              />
            ) : null}

            {m !== "snack" ? (
              <button
                type="button"
                onClick={() => {
                  setPickerMeal(m);
                  setSheet({ kind: "picker", meal: m });
                }}
                className="mt-2 inline-flex min-h-11 items-center font-semibold text-food underline-offset-4 hover:underline"
              >
                Añadir a {MEAL_LABEL[m].toLowerCase()}
              </button>
            ) : null}
          </section>
        );
      })}

      <Sheet
        open={sheet?.kind === "picker"}
        onClose={() => setSheet(null)}
        title={`Añadir a ${MEAL_LABEL[pickerMeal].toLowerCase()}`}
      >
        {sheet?.kind === "picker" ? (
          <FoodPicker
            day={day}
            onOptimistic={run}
            initialMeal={sheet.meal}
            initialFoods={foods}
            recentIds={recentIds}
            onMealChange={setPickerMeal}
            onDone={() => setSheet(null)}
          />
        ) : null}
      </Sheet>

      <Sheet open={sheet?.kind === "entry"} onClose={() => setSheet(null)} title="Editar registro">
        {sheet?.kind === "entry" ? (
          <EntryEditor
            key={sheet.entry.id}
            entry={sheet.entry}
            food={foods.find((f) => f.id === sheet.entry.foodId) ?? null}
            onDone={() => setSheet(null)}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={sheet?.kind === "plan"}
        onClose={() => setSheet(null)}
        title={sheet?.kind === "plan" ? `${MEAL_LABEL[sheet.meal]} · ${plan?.name ?? "tu plan"}` : "Plan"}
      >
        {sheet?.kind === "plan" ? <PlanInfo
            ev={evalDay.meals[sheet.meal]}
            plan={plan}
            meal={sheet.meal}
            goalType={goalTypeOf(goals)}
            adjusted={adjusted}
            adjustedKcal={adjMeals[sheet.meal] ?? null}
          /> : null}
      </Sheet>
    </>
  );
}

/** Anotar con un toque: cada opción del plan y «Repetir lo de ayer». */
function QuickRow({
  meal,
  options,
  yesterday,
  onOption,
  onRepeat,
}: {
  meal: Meal;
  options: PlanOption[];
  yesterday: EntryView[];
  onOption: (index: number) => void;
  onRepeat: (list: EntryView[]) => void;
}) {
  if (!options.length && !yesterday.length) return null;
  const yKcal = yesterday.reduce((a, e) => a + e.kcal, 0);
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`Anotar ${MEAL_LABEL[meal].toLowerCase()} con un toque`}>
      {options.map((o, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onOption(i)}
          aria-label={`Anotar ${optionLabel(meal, i, o)}: ${o.foods.map((f) => `${f.name} ${formatFixed(f.grams)} g`).join(", ")}`}
          className={cn(chipClass, "min-h-11 flex-col items-start gap-0 border-food/40 px-3 py-1 text-left leading-tight")}
        >
          <span className="font-semibold text-food">+ {optionShortName(i, o)}</span>
          <span className="text-xs text-muted-foreground">{formatFixed(optionTotals(o).kcal)} kcal</span>
        </button>
      ))}
      {yesterday.length ? (
        <button
          type="button"
          onClick={() => onRepeat(yesterday)}
          aria-label={`Repetir lo de ayer en ${MEAL_LABEL[meal].toLowerCase()}: ${yesterday.map((e) => e.name).join(", ")}`}
          className={cn(chipClass, "min-h-11 flex-col items-start gap-0 px-3 py-1 text-left leading-tight")}
        >
          <span className="font-semibold">↻ Repetir lo de ayer</span>
          <span className="text-xs text-muted-foreground">
            {yesterday.length} {yesterday.length === 1 ? "alimento" : "alimentos"} · {formatFixed(yKcal)} kcal
          </span>
        </button>
      ) : null}
    </div>
  );
}

function MealVerdict({
  ev,
  pendingMark,
  onMark,
  onPlan,
  meal,
  goalType,
  adjustedKcal,
}: {
  ev: DayEval["meals"][Meal];
  pendingMark: string | null;
  onMark: (m: Mark) => void;
  onPlan: () => void;
  meal: Meal;
  goalType: GoalType;
  /** Parte del objetivo ajustado de hoy para esta toma (solo si aún falta). */
  adjustedKcal: number | null;
}) {
  const tg = ev.target;
  const color = mealStatusColor(ev.status);
  const label = ev.status ? MEAL_STATUS_LABEL[ev.status] : "Sin registrar";
  const detail = ev.mark ? "marcado a mano" : ev.auto ? ev.why : "Anota lo que comes y se calcula solo";
  return (
    <>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Objetivo: {tg.kcal} kcal · P {tg.protein} · H {tg.carbs} · G {tg.fat} g
      </p>
      {adjustedKcal != null && adjustedKcal !== tg.kcal ? (
        <p className="mt-0.5 text-sm font-semibold text-food">Para compensar hoy: unas {formatFixed(adjustedKcal)} kcal</p>
      ) : null}
      <MacroBars
        totals={ev.totals}
        target={tg}
        label={`de ${MEAL_LABEL[meal].toLowerCase()}`}
        showKcal
        band={kcalBand(tg.kcal, goalType, "meal")}
        className="mt-2.5"
      />
      <p className="mt-1.5 text-sm text-muted-foreground">Proteína mínima: {tg.proteinMin} g</p>
      <p className="mt-1.5" style={{ color }}>
        <b>{label}</b> <span className="text-sm text-muted-foreground">· {detail}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Marca manual de ${MEAL_LABEL[meal].toLowerCase()}`}>
        <span className="text-sm text-muted-foreground">A mano:</span>
        {MARKS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={ev.mark === k}
            disabled={pendingMark !== null}
            onClick={() => onMark(k)}
            className={cn(chipClass, "min-h-11 px-3 text-sm", ev.mark === k && MARK_ACTIVE[k])}
          >
            {pendingMark === `${meal}:${k}` ? "…" : MARK_LABEL[k]}
          </button>
        ))}
        <button type="button" onClick={onPlan} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-food underline-offset-4 hover:underline">
          Ver plan
        </button>
      </div>
    </>
  );
}

function PlanInfo({
  ev,
  plan,
  meal,
  goalType,
  adjusted,
  adjustedKcal,
}: {
  ev: DayEval["meals"][Meal];
  plan: PlanView | null;
  meal: Meal;
  goalType: GoalType;
  adjusted: AdjustedTarget | null;
  adjustedKcal: number | null;
}) {
  const tg = ev.target;
  const range = KCAL_RANGES[goalType].meal;
  const rule = goalRuleText(goalType);
  const p = plan?.meals[meal];
  return (
    <div className="flex flex-col gap-3">
      {plan?.assignedBy ? (
        <span className="self-start rounded-full bg-food/12 px-2.5 py-0.5 text-sm font-semibold text-food">
          De {plan.assignedBy}
        </span>
      ) : null}
      <div className="rounded-xl bg-surface-2 p-3">
        <b>Objetivo de esta toma</b>
        <div className="mt-1 text-2xl font-semibold tabular-nums">
          {tg.kcal} kcal · P {tg.protein} · H {tg.carbs} · G {tg.fat} g
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Cuenta como cumplida entre {Math.round(tg.kcal * range.min)} y {Math.round(tg.kcal * range.max)} kcal y
          con al menos {tg.proteinMin} g de proteína.{tg.auto ? " Calculado repartiendo tu objetivo diario." : ""}
        </p>
      </div>
      <div className="rounded-xl border border-food/30 bg-food/10 p-3">
        <b>Tipo de objetivo: {GOAL_TYPE_LABEL[goalType]}</b>
        <p className="mt-1 text-sm text-muted-foreground">{rule.meal}</p>
        <p className="mt-1 text-sm text-muted-foreground">{rule.day}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Si una toma no cumple sola pero el día sí, cuenta como compensada.
        </p>
      </div>
      <div className="rounded-xl border border-line p-3">
        <b>Objetivo ajustado de hoy</b>
        {adjusted ? (
          <p className="mt-1 text-sm">
            Hoy: <b className="tabular-nums">{formatFixed(adjusted.kcal)} kcal</b> (fijo {formatFixed(adjusted.fixed)}).
            {adjustedKcal != null ? ` Para esta toma: unas ${formatFixed(adjustedKcal)} kcal.` : ""}
          </p>
        ) : null}
        <p className="mt-1 text-sm text-muted-foreground">{adjustedRuleText(goalType)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Lo que queda del día se reparte entre las tomas que faltan en la misma proporción que tu plan.
        </p>
      </div>
      {p?.items.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {p.items.map((i, n) => (
            <li key={n} className="px-3 py-2.5">
              {i}
            </li>
          ))}
        </ul>
      ) : null}
      {p?.options.length ? (
        <div className="flex flex-col gap-2">
          <b>Opciones</b>
          {p.options.map((o, i) => {
            const t = optionTotals(o);
            return (
              <div key={i} className="rounded-xl border border-line p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <b>{optionLabel(meal, i, o)}</b>
                  <span className="text-sm text-muted-foreground tabular-nums">{formatFixed(t.kcal)} kcal · P {formatFixed(t.protein)} g</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{o.foods.map((f) => `${f.name} (${formatFixed(f.grams)} g)`).join(" · ")}</p>
              </div>
            );
          })}
        </div>
      ) : null}
      {p?.note ? <p className="text-sm text-muted-foreground">{p.note}</p> : null}
      <Link href="/ajustes#plan" className={ghostBtn}>
        Editar plan por comidas
      </Link>
    </div>
  );
}

function EntryEditor({ entry, food, onDone }: { entry: EntryView; food: FoodView | null; onDone: () => void }) {
  const per = food ?? per100FromEntry(entry);
  const [name, setName] = useState(entry.name);
  const [meal, setMeal] = useState<EntryMeal>(entry.meal);
  const [grams, setGrams] = useState(numText(entry.grams));
  const [k, setK] = useState(numText(entry.kcal));
  const [p, setP] = useState(numText(entry.protein));
  const [c, setC] = useState(numText(entry.carbs));
  const [f, setF] = useState(numText(entry.fat));
  const [error, setError] = useState<string>();
  const day = useDay();
  const pending = false;

  function changeGrams(v: string) {
    setGrams(v);
    if (!per) return;
    const m = macrosForGrams(per, parseDecimal(v));
    setK(numText(m.kcal));
    setP(numText(m.protein));
    setC(numText(m.carbs));
    setF(numText(m.fat));
  }

  const meals: EntryMeal[] = entry.meal === "snack" ? [...MEALS, "snack"] : [...MEALS];

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (per && !parseDecimal(grams)) return setError("Indica la cantidad.");
        setError(undefined);
        const values = {
          id: entry.id,
          name,
          meal,
          grams: per ? parseDecimal(grams) : 0,
          kcal: parseDecimal(k),
          protein: parseDecimal(p),
          carbs: parseDecimal(c),
          fat: parseDecimal(f),
        };
        // Se cierra al momento; el cambio ya se ve y se guarda detrás.
        day.run({ t: "update", entry: { ...entry, ...values } }, () => updateEntry(values));
        onDone();
      }}
    >
      <TextField label="Nombre" value={name} onChange={setName} />
      <div className={labelClass}>
        <label htmlFor="entry-meal">Comida</label>
        <select id="entry-meal" className={inputClass} value={meal} onChange={(e) => setMeal(e.target.value as EntryMeal)}>
          {meals.map((m) => (
            <option key={m} value={m}>
              {MEAL_LABEL[m]}
            </option>
          ))}
        </select>
      </div>
      {per ? (
        <>
          <NumField label="Cantidad (g o ml)" value={grams} onChange={changeGrams} />
          <div className="flex flex-wrap gap-1.5">
            {[30, 50, 100, 150, 200, 250].map((n) => (
              <button key={n} type="button" className={chipClass} onClick={() => changeGrams(String(n))}>
                {n} g
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Al cambiar la cantidad se recalculan los valores. También puedes corregirlos a mano.
          </p>
        </>
      ) : null}
      <NumField label="Calorías (kcal)" value={k} onChange={setK} />
      <div className="grid grid-cols-3 gap-2">
        <NumField label="Proteína (g)" value={p} onChange={setP} />
        <NumField label="Hidratos (g)" value={c} onChange={setC} />
        <NumField label="Grasa (g)" value={f} onChange={setF} />
      </div>
      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </button>
      <button
        type="button"
        className={dangerBtn}
        disabled={pending}
        onClick={() => {
          day.run({ t: "remove", id: entry.id }, () => deleteEntry(entry.id));
          onDone();
        }}
      >
        Quitar del registro
      </button>
    </form>
  );
}
