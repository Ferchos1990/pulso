import { z } from "zod";

export const MUSCLE_GROUPS = ["chest", "back", "legs", "shoulders", "arms", "core", "cardio"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** Nombre en español de cada grupo muscular (como en Pulso v1). */
export const MUSCLE_GROUP_LABEL: Record<MuscleGroup, string> = {
  chest: "Pecho",
  back: "Espalda",
  legs: "Pierna",
  shoulders: "Hombro",
  arms: "Brazos",
  core: "Core",
  cardio: "Cardio",
};

const uuid = z.uuid("Identificador no válido.");
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} no puede tener más de ${max} caracteres.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const exerciseSchema = z.object({
  name: z
    .string({ error: "Escribe el nombre del ejercicio." })
    .trim()
    .min(1, "Escribe el nombre del ejercicio.")
    .max(80, "El nombre no puede tener más de 80 caracteres."),
  muscleGroup: z.enum(MUSCLE_GROUPS, { error: "Elige un grupo muscular." }),
});

export const routineItemSchema = z.object({
  exerciseId: uuid,
  sets: z.coerce
    .number({ error: "Las series deben ser un número." })
    .int("Las series deben ser un número entero.")
    .min(1, "Pon al menos 1 serie.")
    .max(20, "Máximo 20 series."),
  reps: z.string().trim().max(20, "Las repeticiones no pueden tener más de 20 caracteres."),
  restSeconds: z.coerce.number().int().min(0).max(900, "El descanso máximo es de 15 minutos."),
  superset: optionalText(10, "La superserie"),
  note: optionalText(300, "La nota"),
  alternative: optionalText(120, "La alternativa"),
});

export const routineSchema = z.object({
  id: uuid.optional(),
  name: z
    .string({ error: "Ponle nombre a la rutina." })
    .trim()
    .min(1, "Ponle nombre a la rutina.")
    .max(80, "El nombre no puede tener más de 80 caracteres."),
  items: z.array(routineItemSchema).max(40, "Máximo 40 ejercicios por rutina."),
});
export type RoutineInput = z.input<typeof routineSchema>;

export const workoutSetSchema = z.object({
  kg: z.number().min(0, "Los kilos no pueden ser negativos.").max(1000, "Revisa los kilos."),
  reps: z.number().int("Las repeticiones deben ser un número entero.").min(0).max(1000, "Revisa las repeticiones."),
  rpe: z.number().min(1, "El RPE va de 1 a 10.").max(10, "El RPE va de 1 a 10.").nullable(),
});

export const workoutSchema = z.object({
  editId: uuid.optional(),
  clientRef: uuid.optional(),
  routineId: uuid.nullable(),
  name: z.string().trim().min(1, "Ponle nombre al entreno.").max(80, "El nombre es demasiado largo."),
  startedAt: z.iso.datetime({ offset: true, error: "Revisa la fecha del entreno." }),
  durationSeconds: z
    .number()
    .int()
    .min(0, "Revisa la duración.")
    .max(24 * 3600, "La duración máxima es de 24 horas."),
  exercises: z
    .array(
      z.object({
        exerciseId: uuid.nullable(),
        name: z.string().trim().min(1).max(120),
        sets: z.array(workoutSetSchema).min(1).max(50),
      }),
    )
    .min(1, "Marca al menos una serie.")
    .max(40, "Demasiados ejercicios."),
});
export type WorkoutInput = z.input<typeof workoutSchema>;

/** Primer mensaje de error de zod, para mostrarlo al usuario. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisa los datos.";
}
