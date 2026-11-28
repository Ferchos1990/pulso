import { z } from "zod";
import { SPORT_IDS } from "@/lib/logic/activity";
import { MEASURES, SKINFOLD_SITES } from "@/lib/logic/body";
import { isDayKey } from "@/lib/logic/dates";
import { BATCH_SIZE, IMPORT_ORDER, MAX_IMPORT_TRACK_POINTS, type ImportKind } from "@/lib/logic/import-v1";
import { MARKS, MEALS } from "@/lib/logic/nutrition";

/**
 * Validación en el servidor de los lotes de importación del Pulso v1.
 * El navegador ya convierte el archivo, pero aquí se vuelve a comprobar todo
 * antes de enviarlo a `import_v1_rows`.
 */

const legacyId = z.string().trim().min(1).max(100);
const name = z.string().trim().min(1).max(200);
const day = z.string().refine(isDayKey);
const iso = z.iso.datetime({ offset: true });
const nn = (max: number) => z.number().finite().min(0).max(max);
const opt = (max: number) => z.string().max(max).nullable();
const maxOf = (key: string) => MEASURES.find((m) => m.key === key)!.max;
const measure = (max: number) => z.number().finite().gt(0).max(max).nullable();

const exerciseRef = {
  exercise_slug: z.string().max(100).nullable(),
  exercise_legacy_id: z.string().max(100).nullable(),
};

const point = z.union([
  z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().int().nonnegative()]),
  z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().int().nonnegative(), z.literal(1)]),
]);

export const importRowSchemas = {
  exercises: z.object({
    legacy_id: legacyId,
    name,
    muscle_group: z.enum(["chest", "back", "legs", "shoulders", "arms", "core", "cardio"]),
  }),
  foods: z.object({
    legacy_id: legacyId,
    name,
    kcal: nn(9999),
    protein: nn(1000),
    carbs: nn(1000),
    fat: nn(1000),
    portion_g: z.number().finite().gt(0).max(99999).nullable(),
  }),
  routines: z.object({
    legacy_id: legacyId,
    name,
    items: z
      .array(
        z.object({
          ...exerciseRef,
          position: z.number().int().min(0).max(500),
          sets: z.number().int().min(1).max(20),
          reps: z.string().min(1).max(40),
          rest_seconds: z.number().int().min(0).max(900),
          superset: opt(20),
          note: opt(500),
          alternative: opt(200),
        }),
      )
      .max(100),
  }),
  workouts: z.object({
    legacy_id: legacyId,
    name,
    started_at: iso,
    duration_seconds: z.number().int().min(0).max(7 * 86400),
    sets: z
      .array(
        z.object({
          ...exerciseRef,
          exercise_name: name,
          ex_position: z.number().int().min(0).max(500),
          set_index: z.number().int().min(0).max(500),
          kg: nn(9999),
          reps: z.number().int().min(0).max(100000),
          rpe: z.number().min(1).max(10).nullable(),
        }),
      )
      .max(2000),
  }),
  activities: z.object({
    legacy_id: legacyId,
    sport: z.enum(SPORT_IDS),
    started_at: iso,
    duration_seconds: z.number().int().min(0).max(7 * 86400),
    distance_m: z.number().int().min(0).max(2_000_000),
    track: z.array(point).max(MAX_IMPORT_TRACK_POINTS).nullable(),
    notes: z.string().max(1000),
  }),
  food_entries: z.object({
    legacy_id: legacyId,
    day,
    meal: z.enum([...MEALS, "snack"]),
    name,
    food_legacy_id: z.string().max(100).nullable(),
    base_food_name: z.string().max(200).nullable(),
    grams: nn(99999),
    kcal: nn(99999),
    protein: nn(9999),
    carbs: nn(9999),
    fat: nn(9999),
  }),
  body: z.object({
    legacy_id: legacyId,
    measured_on: day,
    weight_kg: measure(maxOf("weight")),
    body_fat_pct: measure(maxOf("fat")),
    waist_cm: measure(maxOf("waist")),
    chest_cm: measure(maxOf("chest")),
    hip_cm: measure(maxOf("hip")),
    arm_cm: measure(maxOf("arm")),
    thigh_cm: measure(maxOf("thigh")),
    skinfolds: z
      .object({
        ...(Object.fromEntries(SKINFOLD_SITES.map((k) => [k, z.number().gt(0).max(100).optional()])) as Record<
          (typeof SKINFOLD_SITES)[number],
          z.ZodOptional<z.ZodNumber>
        >),
        sum: z.number().gt(0).max(maxOf("sum")),
      })
      .strict()
      .nullable(),
    notes: opt(1000),
  }),
  meal_marks: z.object({ day, meal: z.enum(MEALS), status: z.enum(MARKS) }),
} satisfies Record<ImportKind, z.ZodType>;

const batchShape = z.object({ kind: z.enum(IMPORT_ORDER), rows: z.array(z.unknown()).min(1) });

/** Valida un lote: tipo conocido, tamaño dentro del límite y cada fila con su esquema. */
export function parseImportBatch(input: unknown): { kind: ImportKind; rows: unknown[] } | null {
  const shape = batchShape.safeParse(input);
  if (!shape.success) return null;
  const { kind } = shape.data;
  const rows = z.array(importRowSchemas[kind]).max(BATCH_SIZE[kind]).safeParse(shape.data.rows);
  return rows.success ? { kind, rows: rows.data } : null;
}

const freq = z.enum(["weekly", "monthly", "off"]);
const macro = z.number().int().min(0).max(2000);
const planMeal = z.object({
  kcal: z.number().int().min(1).max(20000),
  protein: macro,
  carbs: macro,
  fat: macro,
  protein_min: macro,
  items: z.array(z.string().max(300)).max(50),
  note: opt(1000),
});

export const importSettingsSchema = z.object({
  goals: z
    .object({ kcal: z.number().int().min(1).max(20000), protein: macro, carbs: macro, fat: macro })
    .nullable(),
  userSettings: z.object({
    rest_default_seconds: z.number().int().min(0).max(900).optional(),
    bell: z.boolean().optional(),
    checkin_weight: freq.optional(),
    checkin_measures: freq.optional(),
  }),
  mealPlan: z
    .object({
      name: z.string().trim().min(1).max(100),
      meals: z.object({ breakfast: planMeal, lunch: planMeal, dinner: planMeal }),
    })
    .nullable(),
});
