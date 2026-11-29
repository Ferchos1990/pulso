"use client";

import { useState } from "react";
import { LineChart } from "@/components/charts";
import type { StrengthExercise } from "./data";

/** Progreso por ejercicio: 1RM estimado y peso máximo (o repeticiones con peso corporal). */
export function StrengthCard({ exercises }: { exercises: StrengthExercise[] }) {
  const [key, setKey] = useState(exercises[0]?.key ?? "");
  const ex = exercises.find((e) => e.key === key) ?? exercises[0];
  return (
    <section aria-label="Progreso por ejercicio" className="rounded-[18px] border border-line bg-surface p-4">
      <b className="text-lg">Progreso por ejercicio</b>
      {ex ? (
        <>
          <label className="mt-2 flex flex-col gap-1.5 text-[15px] font-semibold">
            Ejercicio
            <select
              className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink outline-none focus-visible:border-gym focus-visible:ring-3 focus-visible:ring-gym/25"
              value={ex.key}
              onChange={(e) => setKey(e.target.value)}
            >
              {exercises.map((e) => (
                <option key={e.key} value={e.key}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <p className="my-2 text-sm text-muted-foreground">
            {ex.bodyweight
              ? "Máximo de repeticiones por sesión (peso corporal)."
              : "1RM estimado (el peso que podrías levantar una vez, calculado con la fórmula de Epley) y peso máximo de cada sesión."}{" "}
            Toca un punto para ver el valor; la línea de puntos marca la tendencia.
          </p>
          {ex.bodyweight ? (
            <LineChart
              labels={ex.labels}
              series={[{ name: "Repeticiones", color: "var(--gym)", values: ex.values }]}
              label={`Repeticiones máximas de ${ex.name}`}
              trend
            />
          ) : (
            <LineChart
              labels={ex.labels}
              series={[
                { name: "1RM estimado (kg)", color: "var(--gym)", values: ex.values },
                { name: "Peso máximo (kg)", color: "var(--body)", values: ex.topKg },
              ]}
              label={`Progreso de fuerza en ${ex.name}`}
              trend
              unit="kg"
              decimals={1}
            />
          )}
        </>
      ) : (
        <div className="mt-2 flex h-[150px] items-center justify-center rounded-xl bg-surface-2 text-[15px] text-muted-foreground">
          Registra entrenos para ver tu progreso
        </div>
      )}
    </section>
  );
}
