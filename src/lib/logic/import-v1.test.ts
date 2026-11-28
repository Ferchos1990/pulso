import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { importSettingsSchema, parseImportBatch } from "@/lib/validation/import";
import type { TrackPoint } from "./activity";
import { BATCH_SIZE, buildBatches, IMPORT_ORDER, parseV1File, thinTrack, type ImportPlan } from "./import-v1";

// Copia de ejemplo con datos inventados (sin datos reales de nadie).
const raw = readFileSync(join(__dirname, "__fixtures__", "pulso-v1-ejemplo.json"), "utf8");

function plan(): ImportPlan {
  const r = parseV1File(raw);
  if (!r.ok) throw new Error(r.error);
  return r.plan;
}

describe("parseV1File", () => {
  it("rechaza lo que no es JSON o no es una copia del v1", () => {
    expect(parseV1File("no es json")).toEqual({ ok: false, error: expect.stringContaining("JSON válido") });
    expect(parseV1File("[1,2]")).toEqual({ ok: false, error: expect.stringContaining("no parece") });
    expect(parseV1File('{"otra":"cosa"}')).toEqual({ ok: false, error: expect.stringContaining("no parece") });
  });

  it("acepta una copia vacía", () => {
    const r = parseV1File('{"settings":{}}');
    expect(r.ok).toBe(true);
    if (r.ok) expect(buildBatches(r.plan.rows)).toEqual([]);
  });
});

describe("resumen", () => {
  it("cuenta lo que se va a importar y lo que se descarta", () => {
    expect(plan().summary).toEqual({
      workouts: 2,
      foodEntries: 4,
      foodDays: 2,
      bodyMeasurements: 2,
      activities: 3,
      routines: 2,
      customFoods: 2,
      customExercises: 2,
      mealMarks: 4,
      hasMealPlan: true,
      hasGoals: true,
      skipped: 6,
      hadPin: true,
    });
  });

  it("nunca incluye el PIN ni el nombre de usuario local", () => {
    const out = JSON.stringify(plan());
    expect(out).not.toContain("usuario-ejemplo");
    expect(out).not.toContain("c2FsLWZpY3RpY2lh");
    expect(out).not.toContain("aGFzaC1maWN0aWNpbw==");
  });
});

describe("conversión según docs/03", () => {
  it("ejercicios propios con grupo muscular en inglés", () => {
    expect(plan().rows.exercises).toEqual([
      { legacy_id: "c-ex1", name: "Remo en anillas", muscle_group: "back" },
      { legacy_id: "c-ex2", name: "Ejercicio de grupo raro", muscle_group: "core" },
    ]);
  });

  it("alimentos propios por 100 g (acepta coma decimal)", () => {
    const [f1, f2] = plan().rows.foods;
    expect(f1).toEqual({ legacy_id: "u-f1", name: "Tortilla de ejemplo", kcal: 150, protein: 10, carbs: 2, fat: 11, portion_g: 120 });
    expect(f2).toMatchObject({ kcal: 95.5, portion_g: null });
  });

  it("rutinas: ejercicio base por slug, propio por id c-…, campos renombrados", () => {
    const [a, b] = plan().rows.routines;
    expect(a!.items).toEqual([
      { exercise_slug: "sentadilla", exercise_legacy_id: null, position: 0, sets: 4, reps: "6-8", rest_seconds: 150, superset: null, note: "Controla la bajada", alternative: null },
      { exercise_slug: null, exercise_legacy_id: "c-ex1", position: 1, sets: 3, reps: "8-12", rest_seconds: 90, superset: null, note: null, alternative: null },
    ]);
    expect(b).toEqual({ legacy_id: "r-b", name: "Rutina", items: [] });
  });

  it("entrenos con series, RPE fuera de rango descartado y nombre por defecto", () => {
    const [w1, w2] = plan().rows.workouts;
    expect(w1).toMatchObject({ legacy_id: "w1", name: "Fullbody A", started_at: "2025-03-03T08:15:00.000Z", duration_seconds: 3720 });
    expect(w1!.sets).toHaveLength(4);
    expect(w1!.sets[1]).toEqual({ exercise_slug: "sentadilla", exercise_legacy_id: null, exercise_name: "Sentadilla", ex_position: 0, set_index: 1, kg: 80, reps: 7, rpe: 9.5 });
    expect(w1!.sets[3]).toMatchObject({ exercise_legacy_id: "c-borrado", exercise_name: "Ejercicio que ya no existe", ex_position: 2, rpe: null });
    expect(w2!.name).toBe("Entreno libre");
  });

  it("actividades: deporte traducido y recorrido limpio", () => {
    const [a1, a2, a3] = plan().rows.activities;
    expect(a1).toMatchObject({ sport: "run", distance_m: 5012, notes: "Rodaje suave" });
    expect(a1!.track).toEqual([
      [40.4168, -3.7038, 1740898800000],
      [40.4178, -3.7028, 1740898810000],
      [40.4188, -3.7018, 1740898900000, 1],
    ]);
    expect(a2).toMatchObject({ sport: "padel", track: null });
    expect(a3!.sport).toBe("other");
  });

  it("comidas: tomas traducidas, alimentos enlazados, sin las borradas", () => {
    const e = plan().rows.food_entries;
    expect(e.map((x) => [x.legacy_id, x.meal])).toEqual([
      ["e1", "breakfast"],
      ["e2", "lunch"],
      ["e3", "snack"],
      ["2025-03-04#0", "dinner"],
    ]);
    expect(e[0]).toMatchObject({ base_food_name: "Avena", food_legacy_id: null, grams: 60, kcal: 233, protein: 10.1 });
    expect(e[1]).toMatchObject({ base_food_name: null, food_legacy_id: "u-f1" });
    expect(e[2]).toMatchObject({ base_food_name: null, food_legacy_id: null, grams: 0 });
  });

  it("cuerpo: pliegues ISAK con nombre v2 y suma, masa muscular como nota, valores imposibles fuera", () => {
    const [b1, b2] = plan().rows.body;
    expect(b1).toMatchObject({ legacy_id: "b1", measured_on: "2025-03-01", weight_kg: 82.4, skinfolds: null, notes: null });
    expect(b2).toMatchObject({
      body_fat_pct: 18.5,
      waist_cm: 86,
      weight_kg: null,
      skinfolds: { subscapular: 12, triceps: 10.5, abdominal: 20, sum: 42.5 },
      notes: "Masa muscular: 41,2 %",
    });
  });

  it("marcas de adherencia", () => {
    expect(plan().rows.meal_marks).toEqual([
      { day: "2025-03-03", meal: "breakfast", status: "ok" },
      { day: "2025-03-03", meal: "lunch", status: "free" },
      { day: "2025-03-03", meal: "dinner", status: "fast" },
      { day: "2025-03-04", meal: "lunch", status: "no" },
    ]);
  });

  it("objetivos, ajustes y plan por comidas", () => {
    const { settings } = plan();
    expect(settings.goals).toEqual({ kcal: 2300, protein: 160, carbs: 240, fat: 70 });
    expect(settings.userSettings).toEqual({ rest_default_seconds: 120, bell: false, checkin_weight: "weekly", checkin_measures: "monthly" });
    expect(settings.mealPlan?.name).toBe("Plan de ejemplo");
    expect(settings.mealPlan?.meals.breakfast).toEqual({ kcal: 460, protein: 32, carbs: 48, fat: 14, protein_min: 22, items: ["Avena con yogur"], note: null });
    expect(settings.mealPlan?.meals.lunch.note).toBe("Verdura libre");
    expect(importSettingsSchema.safeParse(settings).success).toBe(true);
  });

  it("un plan incompleto no se importa", () => {
    const r = parseV1File(JSON.stringify({ settings: { mealPlan: { Desayuno: { kcal: 400 } } } }));
    expect(r.ok && r.plan.settings.mealPlan).toBe(null);
  });
});

describe("lotes", () => {
  it("van en orden de dependencias y todos pasan la validación del servidor", () => {
    const batches = buildBatches(plan().rows);
    const kinds = batches.map((b) => b.kind);
    expect(kinds).toEqual([...kinds].sort((a, b) => IMPORT_ORDER.indexOf(a) - IMPORT_ORDER.indexOf(b)));
    for (const b of batches) expect(parseImportBatch(b), b.kind).not.toBeNull();
  });

  it("respetan el tamaño máximo por tipo", () => {
    const many = Array.from({ length: 701 }, (_, i) => ({ id: `e${i}`, meal: "Comida", name: "X", kcal: 100 }));
    const r = parseV1File(JSON.stringify({ food: { "2025-01-01": many } }));
    if (!r.ok) throw new Error(r.error);
    const sizes = buildBatches(r.plan.rows).map((b) => b.rows.length);
    expect(sizes).toEqual([BATCH_SIZE.food_entries, BATCH_SIZE.food_entries, 701 - 2 * BATCH_SIZE.food_entries]);
  });

  it("el servidor rechaza lotes manipulados", () => {
    expect(parseImportBatch({ kind: "otra", rows: [{}] })).toBeNull();
    expect(parseImportBatch({ kind: "meal_marks", rows: [] })).toBeNull();
    expect(parseImportBatch({ kind: "meal_marks", rows: [{ day: "2025-01-01", meal: "lunch", status: "hackeado" }] })).toBeNull();
    expect(parseImportBatch({ kind: "body", rows: [{ legacy_id: "x", measured_on: "2025-01-01", weight_kg: 5000 }] })).toBeNull();
    const big = Array.from({ length: BATCH_SIZE.workouts + 1 }, () => ({}));
    expect(parseImportBatch({ kind: "workouts", rows: big })).toBeNull();
  });

  it("descarta campos extra (p. ej. user_id) antes de enviarlos a la base de datos", () => {
    const b = parseImportBatch({ kind: "meal_marks", rows: [{ day: "2025-01-01", meal: "lunch", status: "ok", user_id: "otro" }] });
    expect(b?.rows[0]).toEqual({ day: "2025-01-01", meal: "lunch", status: "ok" });
  });
});

describe("thinTrack", () => {
  it("reduce recorridos enormes conservando inicio, fin y cortes de tramo", () => {
    const pts: TrackPoint[] = Array.from({ length: 40000 }, (_, i) => (i === 20001 ? [40, -3, i, 1] : [40, -3, i]));
    const out = thinTrack(pts);
    expect(out.length).toBeLessThanOrEqual(15000);
    expect(out[0]).toEqual(pts[0]);
    expect(out.at(-1)).toEqual(pts.at(-1));
    expect(out.some((p) => p[3] === 1)).toBe(true);
  });

  it("no toca recorridos normales", () => {
    const pts: TrackPoint[] = [[1, 2, 3], [1, 2, 4]];
    expect(thinTrack(pts)).toBe(pts);
  });
});
