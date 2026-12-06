import { z } from "zod";
import { isDayKey } from "@/lib/logic/dates";
import { MAX_OPTION_FOODS, MAX_OPTIONS } from "@/lib/logic/meal-options";
import { FOOD_CATEGORIES, GOAL_TYPES, MARKS, MEALS } from "@/lib/logic/nutrition";

export { firstError } from "./training";

const name = (label: string) =>
  z
    .string({ error: `Escribe ${label}.` })
    .trim()
    .min(1, `Escribe ${label}.`)
    .max(80, "El nombre no puede tener más de 80 caracteres.");

const amount = (label: string, max: number) =>
  z
    .number({ error: `${label}: escribe un número.` })
    .finite(`${label}: escribe un número.`)
    .min(0, `${label} no puede ser negativo.`)
    .max(max, `${label}: el valor parece demasiado alto.`);

export const barcodeSchema = z.string().regex(/^\d{8,14}$/, "Código de barras no válido.");

export const daySchema = z.string().refine(isDayKey, "Fecha no válida.");
export const mealSchema = z.enum(MEALS, { error: "Elige desayuno, comida o cena." });
/** Anotar una opción del plan entera. */
export const planOptionLogSchema = z.object({ day: daySchema, meal: mealSchema, index: z.number().int().min(0).max(MAX_OPTIONS - 1) });
/** Repetir en una toma lo anotado el día anterior. */
export const repeatMealSchema = z.object({ day: daySchema, meal: mealSchema });

/** Al editar se admite `snack` (datos antiguos) para no perder la toma original. */
export const entryMealSchema = z.enum([...MEALS, "snack"], { error: "Elige desayuno, comida o cena." });

const macros = {
  kcal: amount("Las calorías", 20000),
  protein: amount("La proteína", 2000),
  carbs: amount("Los hidratos", 2000),
  fat: amount("La grasa", 2000),
};

/** Añadir un alimento del buscador: los valores se calculan en el servidor. */
export const addFoodEntrySchema = z.object({
  day: daySchema,
  meal: mealSchema,
  foodId: z.uuid("Alimento no válido."),
  grams: amount("La cantidad", 5000).refine((g) => g > 0, "Indica la cantidad."),
});

/** Añadido rápido: kcal y macros a mano, sin alimento. */
export const quickAddSchema = z.object({
  day: daySchema,
  meal: mealSchema,
  name: z
    .string()
    .trim()
    .max(80, "El nombre no puede tener más de 80 caracteres.")
    .transform((v) => v || "Añadido rápido"),
  ...macros,
  kcal: macros.kcal.refine((k) => k > 0, "Indica las calorías."),
});

export const updateEntrySchema = z.object({
  id: z.uuid("Registro no válido."),
  name: name("el nombre"),
  meal: entryMealSchema,
  grams: amount("La cantidad", 5000),
  ...macros,
});

export const markSchema = z.object({
  day: daySchema,
  meal: mealSchema,
  status: z.enum(MARKS).nullable(),
});

/** Alimento propio: valores para `base` g (100 si vienen de la etiqueta). */
export const foodSchema = z.object({
  name: name("el nombre del alimento"),
  base: amount("La cantidad de referencia", 5000).refine((b) => b > 0, "Indica para cuántos gramos son los valores."),
  portion: amount("La ración", 5000),
  ...macros,
  kcal: macros.kcal.refine((k) => k >= 0, "Indica las calorías."),
  category: z.enum(FOOD_CATEGORIES, { error: "Elige una categoría." }).default("other"),
  /** Código de barras (alimentos creados con el escáner). */
  barcode: barcodeSchema.optional(),
});

export const goalsSchema = z.object({
  kcal: z
    .number({ error: "Calorías: escribe un número." })
    .int("Calorías: sin decimales.")
    .min(800, "El objetivo de calorías debe ser de al menos 800 kcal.")
    .max(8000, "El objetivo de calorías no puede pasar de 8000 kcal."),
  protein: z.number({ error: "Proteína: escribe un número." }).int("Proteína: sin decimales.").min(0).max(600, "Proteína: el valor parece demasiado alto."),
  carbs: z.number({ error: "Hidratos: escribe un número." }).int("Hidratos: sin decimales.").min(0).max(1500, "Hidratos: el valor parece demasiado alto."),
  fat: z.number({ error: "Grasa: escribe un número." }).int("Grasa: sin decimales.").min(0).max(600, "Grasa: el valor parece demasiado alto."),
  goalType: z.enum(GOAL_TYPES, { error: "Elige déficit, mantenimiento o superávit." }),
});

/** Alimento de una opción del plan. Si tiene `foodId`, el servidor recalcula los valores. */
export const optionFoodSchema = z.object({
  foodId: z.uuid("Alimento no válido.").nullable(),
  name: name("el nombre del alimento"),
  grams: amount("La cantidad", 5000).refine((g) => g > 0, "Indica la cantidad de cada alimento de la opción."),
  ...macros,
});

export const planOptionSchema = z.object({
  name: z.string().trim().max(60, "El nombre de la opción puede tener hasta 60 caracteres."),
  foods: z
    .array(optionFoodSchema)
    .min(1, "Cada opción necesita al menos un alimento.")
    .max(MAX_OPTION_FOODS, `Máximo ${MAX_OPTION_FOODS} alimentos por opción.`),
});

const planItem = z.object({
  kcal: z.number().int().min(1, "Indica las kcal de cada toma.").max(6000, "Las kcal de una toma parecen demasiado altas."),
  protein: z.number().int().min(0).max(500),
  carbs: z.number().int().min(0).max(1000),
  fat: z.number().int().min(0).max(500),
  proteinMin: z.number().int().min(0).max(500),
  items: z.array(z.string().trim().max(200, "Cada opción puede tener hasta 200 caracteres.")).max(30, "Máximo 30 opciones por toma."),
  note: z.string().trim().max(500, "La nota puede tener hasta 500 caracteres."),
  options: z.array(planOptionSchema).max(MAX_OPTIONS, `Máximo ${MAX_OPTIONS} opciones por toma.`).default([]),
});

export const mealPlanSchema = z
  .object({
    name: z.string().trim().max(60, "El nombre del plan puede tener hasta 60 caracteres."),
    meals: z.object({ breakfast: planItem, lunch: planItem, dinner: planItem }),
  })
  .superRefine((p, ctx) => {
    for (const m of MEALS) {
      if (p.meals[m].proteinMin > p.meals[m].protein) {
        ctx.addIssue({ code: "custom", message: "El mínimo de proteína no puede ser mayor que la proteína de la toma." });
        return;
      }
    }
  });

export type MealPlanInput = z.input<typeof mealPlanSchema>;

/** Fila de `nutrition_goals` a partir de los objetivos validados (camelCase → columnas). */
export function goalsRow({ goalType, ...macros }: z.infer<typeof goalsSchema>) {
  return { ...macros, goal_type: goalType };
}
