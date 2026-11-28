import { z } from "zod";
import { isDayKey } from "@/lib/logic/dates";
import { MEASURES, SKINFOLD_SITES, skinfoldSum } from "@/lib/logic/body";

export { firstError } from "./training";

const limit = (key: string) => MEASURES.find((m) => m.key === key)!;

/** Valor opcional: null si está vacío; si viene, positivo y por debajo del máximo de la medida. */
const value = (key: string) => {
  const m = limit(key);
  return z
    .number({ error: `${m.label}: escribe un número.` })
    .finite(`${m.label}: escribe un número.`)
    .gt(0, `${m.label}: el valor debe ser mayor que 0.`)
    .max(m.max, `${m.label}: el valor parece demasiado alto.`)
    .nullable();
};

const fold = z
  .number({ error: "Pliegue: escribe un número." })
  .finite("Pliegue: escribe un número.")
  .gt(0, "Pliegue: el valor debe ser mayor que 0.")
  .max(100, "Pliegue: el valor parece demasiado alto (máx. 100 mm).")
  .nullable();

export const bodyEntrySchema = z
  .object({
    id: z.uuid("Registro no válido.").nullable(),
    date: z.string().refine(isDayKey, "Fecha no válida."),
    weight: value("weight"),
    fat: value("fat"),
    waist: value("waist"),
    chest: value("chest"),
    hip: value("hip"),
    arm: value("arm"),
    thigh: value("thigh"),
    skinfolds: z.object(Object.fromEntries(SKINFOLD_SITES.map((k) => [k, fold])) as Record<(typeof SKINFOLD_SITES)[number], typeof fold>),
    notes: z.string().trim().max(1000, "Las notas pueden tener hasta 1000 caracteres."),
  })
  .refine(
    (e) =>
      [e.weight, e.fat, e.waist, e.chest, e.hip, e.arm, e.thigh, ...Object.values(e.skinfolds)].some((v) => v != null),
    "Rellena al menos un dato.",
  );

export type BodyEntryInput = z.input<typeof bodyEntrySchema>;

export const checkinSchema = z.object({
  which: z.enum(["weight", "measures"]),
  freq: z.enum(["weekly", "monthly", "off"], { error: "Elige semanal, mensual o sin aviso." }),
});

/** Fila de body_measurements a partir de un registro validado. La suma de pliegues se calcula aquí. */
export function bodyRow(e: z.output<typeof bodyEntrySchema>) {
  const folds: Record<string, number> = {};
  for (const k of SKINFOLD_SITES) {
    const v = e.skinfolds[k];
    if (v != null) folds[k] = Math.round(v * 10) / 10;
  }
  const sum = skinfoldSum(folds);
  return {
    measured_on: e.date,
    weight_kg: e.weight,
    body_fat_pct: e.fat,
    waist_cm: e.waist,
    chest_cm: e.chest,
    hip_cm: e.hip,
    arm_cm: e.arm,
    thigh_cm: e.thigh,
    // La suma se guarda junto a los pliegues (clave `sum`, ver docs/03).
    skinfolds: sum == null ? null : { ...folds, sum },
    notes: e.notes || null,
  };
}
