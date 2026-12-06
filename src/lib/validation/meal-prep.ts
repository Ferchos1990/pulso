import { z } from "zod";
import { MAX_BATCH_INGREDIENTS, MAX_BATCH_SERVINGS, MAX_SLOT_SERVINGS } from "@/lib/logic/meal-prep";
import { daySchema, mealSchema, optionFoodSchema } from "./nutrition";

export { firstError } from "./training";

const foods = (min: string) =>
  z
    .array(optionFoodSchema)
    .min(1, min)
    .max(MAX_BATCH_INGREDIENTS, `Máximo ${MAX_BATCH_INGREDIENTS} alimentos.`);

/** Crear o editar un lote. */
export const batchSchema = z.object({
  id: z.uuid().nullable(),
  name: z
    .string({ error: "Escribe el nombre del lote." })
    .trim()
    .min(1, "Escribe el nombre del lote.")
    .max(80, "El nombre puede tener hasta 80 caracteres."),
  servings: z
    .number({ error: "Indica el número de raciones." })
    .int("Las raciones van en números enteros.")
    .min(1, "Indica al menos 1 ración.")
    .max(MAX_BATCH_SERVINGS, `Máximo ${MAX_BATCH_SERVINGS} raciones.`),
  ingredients: foods("Añade al menos un ingrediente."),
});

const servings = z
  .number({ error: "Indica las raciones." })
  .finite()
  .min(0.25, "Indica al menos un cuarto de ración.")
  .max(MAX_SLOT_SERVINGS, `Máximo ${MAX_SLOT_SERVINGS} raciones en una toma.`);

/** Planificar una toma: raciones de un lote o una comida suelta. */
export const slotSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("batch"), day: daySchema, meal: mealSchema, batchId: z.uuid("Lote no válido."), servings }),
  z.object({
    kind: z.literal("loose"),
    day: daySchema,
    meal: mealSchema,
    name: z.string().trim().max(80, "El nombre puede tener hasta 80 caracteres."),
    foods: foods("Añade al menos un alimento."),
  }),
]);

export const slotKeySchema = z.object({ day: daySchema, meal: mealSchema });
export const weekSchema = z.object({ day: daySchema });

/** «Cumplí el meal prep»: gramos de cada alimento (opcional, para ajustar la cantidad). */
export const followSchema = z.object({
  slotId: z.uuid("Toma no válida."),
  grams: z.array(z.number().finite().min(0).max(5000)).max(MAX_BATCH_INGREDIENTS).nullable(),
});
export const slotIdSchema = z.object({ slotId: z.uuid("Toma no válida.") });
