"use client";

import { useId, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { SPORTS, type SportId } from "@/lib/logic/activity";
import { formatKeyShort } from "@/lib/logic/dates";
import {
  GOAL_KIND_LABEL,
  MEASURE_LABEL,
  METHOD_LABEL,
  NEW_GOAL_KINDS,
  parseBodyTarget,
  resolveBodyTarget,
  type BodyMeasure,
  type FrequencyScope,
  type GoalPeriod,
  type StrengthMethod,
} from "@/lib/logic/goals";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { NumField, TextField } from "../../comida/_components/fields";
import { chipClass, inputClass, labelClass, primaryBtn } from "../../comida/_components/ui";
import { createGoal } from "../actions";
import { KIND_COLOR } from "./goal-card";

export type ExerciseOption = { id: string; name: string };
/** Valor actual de cada medida (peso: media de 7 días). */
export type BodyNow = Record<BodyMeasure, number | null>;

type NewKind = (typeof NEW_GOAL_KINDS)[number];

const on = "border-ink bg-ink text-surface hover:bg-ink";

/** Ejemplos de cada tipo, para elegir sin dudas. */
const EXAMPLES: Record<NewKind, string[]> = {
  body: ["Bajar 2 kg", "Subir a 70 kg", "Cintura de 80 cm", "Bajar el sumatorio de pliegues"],
  distance: ["Correr 100 km este año", "Remar 20 km al mes", "Andar 10 km a la semana"],
  strength: ["Levantar 80 kg en press banca", "1RM de 120 kg en sentadilla"],
  frequency: ["Entrenar 3 veces por semana", "12 entrenos al mes", "150 entrenos en el año"],
  free: ["Correr una maratón", "Aprender a nadar crol", "Hacer el Camino de Santiago"],
};

const KIND_TEXT: Record<NewKind, string> = {
  body: "Peso, cintura o pliegues",
  distance: "Kilómetros en un deporte",
  strength: "Kilos en un ejercicio",
  frequency: "Veces que entrenas",
  free: "Escribe lo que quieras y márcala tú como cumplida",
};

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

const dec = (v: number) => formatFixed(v, Number.isInteger(v) ? 0 : 1);

/** Meta nueva en dos pasos: primero el tipo (con ejemplos), luego los detalles. */
export function GoalForm({
  years,
  exercises,
  bodyNow,
  today,
  onDone,
}: {
  years: number[];
  exercises: ExerciseOption[];
  bodyNow: BodyNow;
  today: string;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<NewKind | null>(null);

  if (!kind) {
    return (
      <fieldset>
        <legend className="mb-2 text-[15px] font-semibold">¿Qué tipo de meta?</legend>
        <div className="flex flex-col gap-2">
          {NEW_GOAL_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className="flex min-h-12 flex-col items-start gap-0.5 rounded-xl border border-line border-l-4 px-3 py-2.5 text-left hover:bg-surface-2"
              style={{ borderLeftColor: KIND_COLOR[k] }}
            >
              <b className="text-base">{GOAL_KIND_LABEL[k]}</b>
              <span className="text-sm">{KIND_TEXT[k]}</span>
              <span className="text-sm text-muted-foreground">Ej.: {EXAMPLES[k].join(" · ")}</span>
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg font-semibold">{GOAL_KIND_LABEL[kind]}</p>
        <button type="button" onClick={() => setKind(null)} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
          ‹ Cambiar tipo
        </button>
      </div>
      <Details key={kind} kind={kind} years={years} exercises={exercises} bodyNow={bodyNow} today={today} onDone={onDone} />
    </div>
  );
}

function Details({
  kind,
  years,
  exercises,
  bodyNow,
  today,
  onDone,
}: {
  kind: NewKind;
  years: number[];
  exercises: ExerciseOption[];
  bodyNow: BodyNow;
  today: string;
  onDone: () => void;
}) {
  const [year, setYear] = useState(years[0]!);
  const [period, setPeriod] = useState<GoalPeriod>(kind === "distance" ? "year" : "week");
  const [scope, setScope] = useState<FrequencyScope>("gym");
  const [sport, setSport] = useState<SportId>("run");
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id ?? "");
  const [method, setMethod] = useState<StrengthMethod>("max");
  const [measure, setMeasure] = useState<BodyMeasure>("weight");
  const [target, setTarget] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");
  const [withSteps, setWithSteps] = useState(false);
  const [steps, setSteps] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const sportId = useId();
  const exId = useId();
  const yearId = useId();
  const deadlineId = useId();
  const bodyHint = useId();

  const m = MEASURE_LABEL[measure];
  const now = bodyNow[measure];
  const parsedBody = bodyText.trim() ? parseBodyTarget(bodyText) : null;
  const bodyTarget = parsedBody ? resolveBodyTarget(parsedBody, now) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    let input: object;
    if (kind === "body") {
      if (!parsedBody) {
        return setError(`No lo entendemos. Escribe, por ejemplo, «bajar 2 ${m.unit}», «subir 1 ${m.unit}» o el valor al que quieres llegar.`);
      }
      input =
        "change" in parsedBody
          ? { kind, year, target: null, change: parsedBody.change, measure }
          : { kind, year, target: parsedBody.value, change: null, measure };
    } else if (kind === "free") {
      input = { kind, year, title, deadline: deadline || null, steps: withSteps ? parseDecimal(steps) : 0 };
    } else {
      const t = parseDecimal(target);
      const ex = exercises.find((x) => x.id === exerciseId);
      input =
        kind === "frequency"
          ? { kind, year, period, target: t, scope, sport: scope === "sport" ? sport : null }
          : kind === "distance"
            ? { kind, year, period, target: t, sport }
            : { kind, year, target: t, exerciseId: ex?.id ?? null, exerciseName: ex?.name ?? "", method };
    }
    setError(undefined);
    start(async () => {
      const r = await createGoal(input);
      if (!r.ok) return setError(r.error);
      onDone();
    });
  }

  const minDeadline = String(year) === today.slice(0, 4) ? today : `${year}-01-01`;

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={submit}>
      {years.length > 1 ? (
        <div className={labelClass}>
          <label htmlFor={yearId}>Año</label>
          <select
            id={yearId}
            className={inputClass}
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setDeadline("");
            }}
          >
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

      {kind === "frequency" || kind === "distance" || kind === "strength" ? (
        <NumField
          label={kind === "frequency" ? "Número de veces" : kind === "distance" ? "Kilómetros" : "Peso objetivo (kg)"}
          value={target}
          onChange={setTarget}
          integer={kind === "frequency"}
        />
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
          <div className={labelClass}>
            <label htmlFor={`${bodyHint}-in`}>¿Qué quieres conseguir?</label>
            <input
              id={`${bodyHint}-in`}
              aria-describedby={bodyHint}
              className={inputClass}
              value={bodyText}
              maxLength={40}
              autoComplete="off"
              placeholder={measure === "weight" ? "bajar 2 kg" : measure === "waist" ? "bajar 3 cm" : "bajar 10 mm"}
              onChange={(e) => setBodyText(e.target.value)}
            />
          </div>
          <div id={bodyHint} className="-mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
            <p>
              Escribe «bajar 2 {m.unit}», «subir 1 {m.unit}» o el valor al que quieres llegar (
              {measure === "weight" ? "«75»" : measure === "waist" ? "«80»" : "«60»"}).
            </p>
            <p>
              {now != null
                ? `${m.label} actual${measure === "weight" ? " (media de 7 días)" : ""}: ${dec(now)} ${m.unit}`
                : `Aún no tienes ${measure === "weight" ? "pesos" : "esta medida"} registrados: escribe el valor al que quieres llegar.`}
            </p>
            {bodyTarget != null ? (
              <p className="font-semibold text-foreground" aria-live="polite">
                Objetivo: {dec(bodyTarget)} {m.unit}
              </p>
            ) : null}
          </div>
        </>
      ) : null}

      {kind === "free" ? (
        <>
          <TextField label="Tu meta" value={title} onChange={setTitle} maxLength={120} placeholder="Correr una maratón" />
          <div className={labelClass}>
            <label htmlFor={deadlineId}>Fecha límite (opcional)</label>
            <input
              id={deadlineId}
              type="date"
              className={inputClass}
              value={deadline}
              min={minDeadline}
              max={`${year}-12-31`}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
          {deadline ? <p className="-mt-2 text-sm text-muted-foreground">Antes del {formatKeyShort(deadline)}.</p> : null}
          <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
            <input type="checkbox" className="size-5 accent-[var(--caution)]" checked={withSteps} onChange={(e) => setWithSteps(e.target.checked)} />
            Seguir el progreso por pasos
          </label>
          {withSteps ? (
            <>
              <NumField label="Número de pasos" value={steps} onChange={setSteps} integer placeholder="4" />
              <p className="-mt-2 text-sm text-muted-foreground">
                Por ejemplo, 4 pasos: apuntarte, entrenar 10 km, la media maratón y la maratón. Irás sumando pasos a mano; al completar el último se marca
                como cumplida.
              </p>
            </>
          ) : (
            <p className="-mt-2 text-sm text-muted-foreground">La marcarás tú como cumplida cuando la consigas.</p>
          )}
        </>
      ) : null}

      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending || (kind === "strength" && !exercises.length)}>
        {pending ? "Guardando…" : "Crear meta"}
      </button>
    </form>
  );
}
