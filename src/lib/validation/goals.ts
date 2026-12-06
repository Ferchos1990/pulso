import { z } from "zod";
import { SPORT_IDS } from "@/lib/logic/activity";

export { firstError } from "./training";

/** Máximo de metas por año (evita listas interminables). */
export const MAX_GOALS_PER_YEAR = 30;

const year = z.number().int().min(2020).max(2100);
const target = (max: number, label = "El objetivo") =>
  z
    .number({ error: `${label}: escribe un número.` })
    .finite(`${label}: escribe un número.`)
    .gt(0, `${label} debe ser mayor que 0.`)
    .max(max, `${label} parece demasiado alto.`);

const period = z.enum(["week", "month", "year"], { error: "Elige el periodo." });

export const goalInputSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({
      kind: z.literal("frequency"),
      year,
      period,
      target: target(1000, "El número de veces").int("El número de veces debe ser entero."),
      scope: z.enum(["gym", "sport", "all"], { error: "Elige qué cuenta." }),
      sport: z.enum(SPORT_IDS).nullable(),
    }),
    z.object({
      kind: z.literal("distance"),
      year,
      period,
      target: target(100000, "La distancia"),
      sport: z.enum(SPORT_IDS, { error: "Elige el deporte." }),
    }),
    z.object({
      kind: z.literal("strength"),
      year,
      target: target(1000, "El peso"),
      exerciseId: z.uuid().nullable(),
      exerciseName: z.string().trim().min(1, "Elige el ejercicio.").max(120),
      method: z.enum(["max", "e1rm"], { error: "Elige cómo se mide." }),
    }),
    z.object({
      kind: z.literal("body"),
      year,
      target: target(1000, "El valor"),
      measure: z.enum(["weight", "waist", "sum"], { error: "Elige la medida." }),
    }),
    z.object({
      kind: z.literal("nutrition"),
      year,
      period: z.enum(["week", "month"], { error: "Elige semanas o meses." }),
      target: target(100, "El porcentaje"),
    }),
  ],
  { error: "Elige el tipo de meta." },
).refine((g) => g.kind !== "frequency" || g.scope !== "sport" || g.sport != null, { message: "Elige el deporte.", path: ["sport"] });

export type GoalInput = z.output<typeof goalInputSchema>;

/** Columnas de la tabla goals para una meta nueva. */
export function goalRow(g: GoalInput) {
  return {
    year: g.year,
    kind: g.kind,
    period: g.kind === "frequency" || g.kind === "distance" || g.kind === "nutrition" ? g.period : "year",
    target: g.target,
    scope: g.kind === "frequency" ? g.scope : null,
    sport: g.kind === "distance" ? g.sport : g.kind === "frequency" && g.scope === "sport" ? g.sport : null,
    exercise_id: g.kind === "strength" ? g.exerciseId : null,
    exercise_name: g.kind === "strength" ? g.exerciseName : null,
    method: g.kind === "strength" ? g.method : null,
    measure: g.kind === "body" ? g.measure : null,
  };
}

export const updateGoalSchema = z.object({
  id: z.uuid("Meta no válida."),
  target: target(100000),
});

export const copyGoalsSchema = z.object({
  fromYear: year,
  items: z
    .array(z.object({ id: z.uuid(), target: target(100000) }))
    .min(1, "Elige al menos una meta.")
    .max(MAX_GOALS_PER_YEAR),
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export const celebrationIdsSchema = z.array(z.uuid()).min(1).max(50);
