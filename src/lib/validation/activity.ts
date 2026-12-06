import { z } from "zod";
import { SPORT_IDS } from "@/lib/logic/activity";
import { REST_OPTIONS } from "@/lib/logic/training";

export { firstError } from "./training";

/** Máximo de puntos de un recorrido (≈ 8 h a un punto cada 2 s). */
export const MAX_TRACK_POINTS = 15000;

const sport = z.enum(SPORT_IDS, { error: "Elige un deporte." });
const notes = z.string().trim().max(1000, "Las notas pueden tener hasta 1000 caracteres.");
const iso = z.iso.datetime({ offset: true, error: "Fecha no válida." });

const point = z.union([
  z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().int().nonnegative()]),
  z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().int().nonnegative(), z.literal(1)]),
]);

/** Actividad grabada con GPS. */
export const recordedActivitySchema = z.object({
  sport,
  startedAt: iso,
  durationSeconds: z.number().int().min(10, "La actividad dura menos de 10 segundos.").max(86400, "La actividad no puede durar más de 24 horas."),
  track: z.array(point).max(MAX_TRACK_POINTS, "El recorrido es demasiado largo para guardarlo."),
  notes,
});

/** Actividad importada de un archivo GPX/TCX (tanda 5). */
export const importedActivitySchema = recordedActivitySchema.extend({
  track: z
    .array(point)
    .min(2, "El recorrido no tiene puntos suficientes.")
    .max(MAX_TRACK_POINTS, "El recorrido es demasiado largo para guardarlo."),
  elevationGainM: z.number().int().min(0).max(20000).nullable(),
});

/** Comprobar duplicados antes de importar: inicio y duración de cada archivo. */
export const importCheckSchema = z
  .array(z.object({ startedAt: iso, durationSeconds: z.number().int().min(0).max(86400) }))
  .min(1)
  .max(50, "Elige como mucho 50 archivos a la vez.");

/** Actividad a mano (sin GPS o de un día pasado) o edición de una existente. */
export const manualActivitySchema = z.object({
  id: z.uuid("Actividad no válida.").nullable(),
  sport,
  date: z.string(),
  time: z.string(),
  minutes: z
    .number({ error: "Duración: escribe un número." })
    .gt(0, "Indica la duración en minutos.")
    .max(1440, "La duración no puede pasar de 24 horas."),
  km: z.number({ error: "Distancia: escribe un número." }).min(0, "La distancia no puede ser negativa.").max(1000, "La distancia parece demasiado alta."),
  notes,
});

export const activityNotesSchema = z.object({ id: z.uuid("Actividad no válida."), notes });

export const trainingSettingsSchema = z.object({
  bell: z.boolean(),
  restDefault: z
    .number()
    .int()
    .refine((v) => (REST_OPTIONS as readonly number[]).includes(v), "Elige un descanso de la lista."),
});
