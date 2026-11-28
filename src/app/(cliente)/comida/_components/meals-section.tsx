"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import {
  MARK_LABEL,
  MARKS,
  MEAL_KCAL_MAX,
  MEAL_KCAL_MIN,
  MEAL_LABEL,
  MEALS,
  macrosForGrams,
  per100FromEntry,
  type DayEval,
  type EntryMeal,
  type Mark,
  type Meal,
} from "@/lib/logic/nutrition";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { deleteEntry, setMealMark, updateEntry } from "../actions";
import type { EntryView, FoodView, PlanView } from "../data";
import { NumField, numText, TextField } from "./fields";
import { FoodPicker } from "./food-picker";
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
  free: "border-body bg-body text-on-accent hover:bg-body",
};

/** Las tres tomas del día con lo anotado, su veredicto y la marca manual. */
export function MealsSection({
  day,
  entries,
  evalDay,
  plan,
  foods,
  recentIds,
  defaultMeal,
}: {
  day: string;
  entries: EntryView[];
  evalDay: DayEval;
  plan: PlanView | null;
  foods: FoodView[];
  recentIds: string[];
  defaultMeal: Meal;
}) {
  const [sheet, setSheet] = useState<SheetState>(null);
  const [pickerMeal, setPickerMeal] = useState<Meal>(defaultMeal);
  const [error, setError] = useState<string>();
  const [pendingMark, setPendingMark] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const hasSnack = entries.some((e) => e.meal === "snack");
  const cards: EntryMeal[] = hasSnack ? [...MEALS, "snack"] : [...MEALS];

  function toggleMark(meal: Meal, mark: Mark, current: Mark | null) {
    setError(undefined);
    setPendingMark(`${meal}:${mark}`);
    startTransition(async () => {
      const r = await setMealMark({ day, meal, status: current === mark ? null : mark });
      if (!r.ok) setError(r.error);
      setPendingMark(null);
    });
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
                pendingMark={pendingMark}
                onMark={(mark) => toggleMark(m, mark, evalDay.meals[m].mark)}
                onPlan={() => setSheet({ kind: "plan", meal: m })}
                meal={m}
              />
            )}

            {list.length ? (
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
                {list.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setSheet({ kind: "entry", entry: e })}
                      className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2"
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
        {sheet?.kind === "plan" ? <PlanInfo ev={evalDay.meals[sheet.meal]} plan={plan} meal={sheet.meal} /> : null}
      </Sheet>
    </>
  );
}

function MealVerdict({
  ev,
  pendingMark,
  onMark,
  onPlan,
  meal,
}: {
  ev: DayEval["meals"][Meal];
  pendingMark: string | null;
  onMark: (m: Mark) => void;
  onPlan: () => void;
  meal: Meal;
}) {
  const tg = ev.target;
  const color = mealStatusColor(ev.status);
  const label = ev.status ? MEAL_STATUS_LABEL[ev.status] : "Sin registrar";
  const detail = ev.mark ? "marcado a mano" : ev.auto ? ev.why : "Anota lo que comes y se calcula solo";
  const max = tg.kcal * MEAL_KCAL_MAX;
  return (
    <>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Objetivo: {tg.kcal} kcal · P {tg.protein} · H {tg.carbs} · G {tg.fat} g
      </p>
      {ev.count ? (
        <>
          <div className="relative mt-2 mb-1 h-2.5 rounded-full bg-surface-2" aria-hidden>
            <i
              className="block h-full rounded-full"
              style={{ width: `${Math.min(100, max ? (ev.totals.kcal / max) * 100 : 0)}%`, background: color }}
            />
            <span
              className="absolute -top-1 h-4.5 w-0.5 bg-ink"
              style={{ left: `${max ? (tg.kcal / max) * 100 : 0}%` }}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {formatFixed(ev.totals.kcal)} de {tg.kcal} kcal · proteína {formatFixed(ev.totals.protein)} de {tg.protein} g
          </p>
        </>
      ) : null}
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

function PlanInfo({ ev, plan, meal }: { ev: DayEval["meals"][Meal]; plan: PlanView | null; meal: Meal }) {
  const tg = ev.target;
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
          Cuenta como cumplida entre {Math.round(tg.kcal * MEAL_KCAL_MIN)} y {Math.round(tg.kcal * MEAL_KCAL_MAX)} kcal y
          con al menos {tg.proteinMin} g de proteína.{tg.auto ? " Calculado repartiendo tu objetivo diario." : ""}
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
  const [pending, startTransition] = useTransition();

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
        startTransition(async () => {
          const r = await updateEntry({
            id: entry.id,
            name,
            meal,
            grams: per ? parseDecimal(grams) : 0,
            kcal: parseDecimal(k),
            protein: parseDecimal(p),
            carbs: parseDecimal(c),
            fat: parseDecimal(f),
          });
          if (!r.ok) setError(r.error);
          else onDone();
        });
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
        onClick={() =>
          startTransition(async () => {
            const r = await deleteEntry(entry.id);
            if (!r.ok) setError(r.error);
            else onDone();
          })
        }
      >
        Quitar del registro
      </button>
    </form>
  );
}
