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

const freeTitle = z.string().trim().min(1, "Escribe tu meta.").max(120, "La meta es demasiado larga (máximo 120 caracteres).");
const deadline = z.iso.date({ error: "La fecha límite no es válida." }).nullable();
/** Pasos de una meta libre: 0 = sin pasos; si no, entre 2 y 100. */
const steps = z
  .number({ error: "Número de pasos: escribe un número." })
  .int("El número de pasos debe ser entero.")
  .refine((v) => v === 0 || (v >= 2 && v <= 100), "Los pasos van de 2 a 100 (o ninguno).");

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
      /** Valor al que llegar. Si viene `change` («bajar 2 kg» → -2), se calcula en el servidor. */
      target: target(1000, "El valor").nullable(),
      change: z
        .number({ error: "Escribe cuánto quieres bajar o subir." })
        .finite()
        .refine((v) => v !== 0 && Math.abs(v) <= 200, "Escribe cuánto quieres bajar o subir.")
        .nullable()
        .default(null),
      measure: z.enum(["weight", "waist", "sum"], { error: "Elige la medida." }),
    }),
    z.object({
      kind: z.literal("free"),
      year,
      title: freeTitle,
      deadline: deadline,
      steps: steps,
    }),
    z.object({
      kind: z.literal("nutrition"),
      year,
      period: z.enum(["week", "month"], { error: "Elige semanas o meses." }),
      target: target(100, "El porcentaje"),
    }),
  ],
  { error: "Elige el tipo de meta." },
)
  .refine((g) => g.kind !== "frequency" || g.scope !== "sport" || g.sport != null, { message: "Elige el deporte.", path: ["sport"] })
  .refine((g) => g.kind !== "body" || g.target != null || g.change != null, { message: "Escribe el objetivo.", path: ["target"] })
  .refine((g) => g.kind !== "free" || g.deadline == null || g.deadline.slice(0, 4) === String(g.year), {
    message: "La fecha límite tiene que ser del mismo año que la meta.",
    path: ["deadline"],
  });

export type GoalInput = z.output<typeof goalInputSchema>;

/** Columnas de la tabla goals para una meta nueva (en cuerpo, `target` ya resuelto). */
export function goalRow(g: GoalInput, resolvedTarget?: number) {
  return {
    year: g.year,
    kind: g.kind,
    period: g.kind === "frequency" || g.kind === "distance" || g.kind === "nutrition" ? g.period : "year",
    target: g.kind === "free" ? Math.max(1, g.steps) : g.kind === "body" ? (resolvedTarget ?? g.target ?? 0) : g.target,
    title: g.kind === "free" ? g.title : null,
    deadline: g.kind === "free" ? g.deadline : null,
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

export const updateFreeGoalSchema = z.object({ id: z.uuid("Meta no válida."), title: freeTitle, deadline, steps });

export const freeGoalStateSchema = z.object({
  id: z.uuid("Meta no válida."),
  /** Pasos hechos (metas con pasos) o null. */
  stepsDone: z.number().int().min(0).max(100).nullable(),
  /** Marcar o desmarcar como cumplida. */
  done: z.boolean(),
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
