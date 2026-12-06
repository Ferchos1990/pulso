"use client";

import { useId, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { SPORTS, type SportId } from "@/lib/logic/activity";
import {
  GOAL_KIND_HINT,
  GOAL_KIND_LABEL,
  GOAL_KINDS,
  MEASURE_LABEL,
  METHOD_LABEL,
  type BodyMeasure,
  type FrequencyScope,
  type GoalKind,
  type GoalPeriod,
  type StrengthMethod,
} from "@/lib/logic/goals";
import { parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { NumField } from "../../comida/_components/fields";
import { chipClass, inputClass, labelClass, primaryBtn } from "../../comida/_components/ui";
import { createGoal } from "../actions";

export type ExerciseOption = { id: string; name: string };

const on = "border-ink bg-ink text-surface hover:bg-ink";

function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[15px] font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={cn(chipClass, value === k && on)}>
            {l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const PERIODS: readonly (readonly [GoalPeriod, string])[] = [
  ["week", "Por semana"],
  ["month", "Por mes"],
  ["year", "En el año"],
];

/** Formulario de una meta nueva. */
export function GoalForm({ years, exercises, onDone }: { years: number[]; exercises: ExerciseOption[]; onDone: () => void }) {
  const [kind, setKind] = useState<GoalKind>("frequency");
  const [year, setYear] = useState(years[0]!);
  const [period, setPeriod] = useState<GoalPeriod>("week");
  const [scope, setScope] = useState<FrequencyScope>("gym");
  const [sport, setSport] = useState<SportId>("run");
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id ?? "");
  const [method, setMethod] = useState<StrengthMethod>("max");
  const [measure, setMeasure] = useState<BodyMeasure>("weight");
  const [nutPeriod, setNutPeriod] = useState<"week" | "month">("week");
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const sportId = useId();
  const exId = useId();
  const yearId = useId();

  const targetLabel =
    kind === "frequency"
      ? "Número de veces"
      : kind === "distance"
        ? "Kilómetros"
        : kind === "strength"
          ? "Peso objetivo (kg)"
          : kind === "body"
            ? `${MEASURE_LABEL[measure].label} objetivo (${MEASURE_LABEL[measure].unit})`
            : "Porcentaje de " + (nutPeriod === "week" ? "semanas" : "meses") + " (%)";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = parseDecimal(target);
    const ex = exercises.find((x) => x.id === exerciseId);
    const input =
      kind === "frequency"
        ? { kind, year, period, target: t, scope, sport: scope === "sport" ? sport : null }
        : kind === "distance"
          ? { kind, year, period, target: t, sport }
          : kind === "strength"
            ? { kind, year, target: t, exerciseId: ex?.id ?? null, exerciseName: ex?.name ?? "", method }
            : kind === "body"
              ? { kind, year, target: t, measure }
              : { kind, year, period: nutPeriod, target: t };
    setError(undefined);
    start(async () => {
      const r = await createGoal(input);
      if (!r.ok) return setError(r.error);
      onDone();
    });
  }

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={submit}>
      <fieldset>
        <legend className="mb-1.5 text-[15px] font-semibold">Tipo de meta</legend>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {GOAL_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k);
                setTarget("");
              }}
              className={cn(
                "flex min-h-12 flex-col items-start rounded-xl border border-line px-3 py-2 text-left hover:bg-surface-2",
                kind === k && "border-ink bg-surface-2",
              )}
            >
              <b>{GOAL_KIND_LABEL[k]}</b>
              <span className="text-sm text-muted-foreground">{GOAL_KIND_HINT[k]}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {years.length > 1 ? (
        <div className={labelClass}>
          <label htmlFor={yearId}>Año</label>
          <select id={yearId} className={inputClass} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {kind === "frequency" ? (
        <Chips
          label="Qué cuenta"
          value={scope}
          onChange={setScope}
          options={[
            ["gym", "Gimnasio"],
            ["sport", "Una actividad"],
            ["all", "Todo"],
          ]}
        />
      ) : null}

      {(kind === "frequency" && scope === "sport") || kind === "distance" ? (
        <div className={labelClass}>
          <label htmlFor={sportId}>Deporte</label>
          <select id={sportId} className={inputClass} value={sport} onChange={(e) => setSport(e.target.value as SportId)}>
            {SPORTS.filter((s) => kind !== "distance" || s.id !== "padel").map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {kind === "frequency" || kind === "distance" ? <Chips label="Periodo" value={period} onChange={setPeriod} options={PERIODS} /> : null}

      {kind === "strength" ? (
        <>
          {exercises.length ? (
            <div className={labelClass}>
              <label htmlFor={exId}>Ejercicio</label>
              <select id={exId} className={inputClass} value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
                {exercises.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Aún no hay ejercicios en tu catálogo.</p>
          )}
          <Chips
            label="Cómo se mide"
            value={method}
            onChange={setMethod}
            options={[
              ["max", "Peso máximo levantado"],
              ["e1rm", "1RM estimado"],
            ]}
          />
          <p className="-mt-2 text-sm text-muted-foreground">
            {method === "e1rm"
              ? `${METHOD_LABEL.e1rm}: el peso que podrías levantar una vez, calculado con tus series (kg × (1 + reps ÷ 30)).`
              : "El mayor peso que hayas levantado en una serie este año."}
          </p>
        </>
      ) : null}

      {kind === "body" ? (
        <>
          <Chips
            label="Medida"
            value={measure}
            onChange={setMeasure}
            options={[
              ["weight", "Peso"],
              ["waist", "Cintura"],
              ["sum", "Σ pliegues"],
            ]}
          />
          {measure === "weight" ? (
            <p className="-mt-2 text-sm text-muted-foreground">Se usa la media de 7 días para que un día suelto no cuente.</p>
          ) : null}
        </>
      ) : null}

      {kind === "nutrition" ? (
        <>
          <Chips
            label="Medir por"
            value={nutPeriod}
            onChange={setNutPeriod}
            options={[
              ["week", "Semanas"],
              ["month", "Meses"],
            ]}
          />
          <p className="-mt-2 text-sm text-muted-foreground">
            {nutPeriod === "week" ? "Una semana cuenta como cumplida" : "Un mes cuenta como cumplido"} si llegas a tu objetivo de comidas cumplidas (Ajustes).
          </p>
        </>
      ) : null}

      <NumField label={targetLabel} value={target} onChange={setTarget} integer={kind === "frequency"} />

      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending || (kind === "strength" && !exercises.length)}>
        {pending ? "Guardando…" : "Crear meta"}
      </button>
    </form>
  );
}
