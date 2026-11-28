/**
 * Importación de la copia JSON del Pulso v1 («Ajustes › Descargar copia»).
 * Convierte nombres y valores según la tabla «Correspondencia con el Pulso v1» de docs/03.
 * Funciones puras: no tocan la base de datos ni el navegador.
 *
 * El PIN local (`settings.profile`) nunca se lee ni se envía: en v2 hay cuenta real.
 */
import { isSportId, parseTrack, type SportId, type TrackPoint } from "./activity";
import { MEASURES, skinfoldSum, type SkinfoldSite } from "./body";
import { isDayKey } from "./dates";
import type { EntryMeal, Mark, Meal } from "./nutrition";

// ─────────────────────────────────────────────
// Tablas de correspondencia (docs/03)
// ─────────────────────────────────────────────

export const MEAL_MAP: Record<string, EntryMeal> = {
  Desayuno: "breakfast",
  Comida: "lunch",
  Cena: "dinner",
  Merienda: "snack",
};

export const PLAN_MEAL_MAP: Record<string, Meal> = { Desayuno: "breakfast", Comida: "lunch", Cena: "dinner" };

export const MARK_MAP: Record<string, Mark> = { ok: "ok", no: "no", libre: "free", ayuno: "fast" };

export const SPORT_MAP: Record<string, SportId> = {
  correr: "run",
  remo: "row",
  bici: "bike",
  caminar: "walk",
  vela: "sail",
  padel: "padel",
  nadar: "swim",
  otro: "other",
};

export const SKINFOLD_MAP: Record<string, SkinfoldSite> = {
  sfSub: "subscapular",
  sfBic: "biceps",
  sfTri: "triceps",
  sfSupra: "supraspinale",
  sfIleo: "iliac_crest",
  sfAbd: "abdominal",
  sfMuslo: "front_thigh",
  sfPier: "medial_calf",
};

export const GROUP_MAP: Record<string, MuscleGroup> = {
  Pecho: "chest",
  Espalda: "back",
  Pierna: "legs",
  Hombro: "shoulders",
  Brazos: "arms",
  Core: "core",
  Cardio: "cardio",
};

export const CHECKIN_MAP: Record<string, CheckinFreq> = { semanal: "weekly", mensual: "monthly", off: "off" };

/**
 * Alimentos base del v1 en su orden: el v1 los identifica como "b0", "b1"…
 * En v2 se buscan por nombre entre los alimentos base (migración 0003).
 */
export const V1_BASE_FOOD_NAMES = [
  "Pechuga de pollo", "Pavo (pechuga)", "Ternera magra", "Lomo de cerdo", "Salmón", "Merluza",
  "Atún al natural (lata)", "Gambas", "Huevo", "Clara de huevo", "Jamón serrano", "Fiambre de pavo",
  "Yogur griego natural", "Queso fresco batido 0%", "Leche semidesnatada", "Queso curado", "Proteína whey (polvo)",
  "Arroz blanco cocido", "Arroz integral cocido", "Pasta cocida", "Patata cocida", "Boniato asado", "Avena",
  "Pan blanco", "Pan integral", "Lentejas cocidas", "Garbanzos cocidos", "Plátano", "Manzana", "Naranja",
  "Fresas", "Arándanos", "Tomate", "Brócoli", "Lechuga", "Calabacín", "Espinacas", "Aceite de oliva",
  "Aguacate", "Almendras", "Nueces", "Crema de cacahuete", "Chocolate negro 85%", "Cerveza", "Vino tinto",
] as const;

// ─────────────────────────────────────────────
// Filas en formato v2 (lo que recibe `import_v1_rows`)
// ─────────────────────────────────────────────

export type MuscleGroup = "chest" | "back" | "legs" | "shoulders" | "arms" | "core" | "cardio";
export type CheckinFreq = "weekly" | "monthly" | "off";

/** Referencia a un ejercicio: base por `slug` o propio por su id del v1 ("c-…"). */
type ExerciseRef = { exercise_slug: string | null; exercise_legacy_id: string | null };

export type ExerciseRow = { legacy_id: string; name: string; muscle_group: MuscleGroup };
export type FoodRow = {
  legacy_id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  portion_g: number | null;
};
export type RoutineItemRow = ExerciseRef & {
  position: number;
  sets: number;
  reps: string;
  rest_seconds: number;
  superset: string | null;
  note: string | null;
  alternative: string | null;
};
export type RoutineRow = { legacy_id: string; name: string; items: RoutineItemRow[] };
export type WorkoutSetRow = ExerciseRef & {
  exercise_name: string;
  ex_position: number;
  set_index: number;
  kg: number;
  reps: number;
  rpe: number | null;
};
export type WorkoutRow = {
  legacy_id: string;
  name: string;
  started_at: string;
  duration_seconds: number;
  sets: WorkoutSetRow[];
};
export type ActivityRow = {
  legacy_id: string;
  sport: SportId;
  started_at: string;
  duration_seconds: number;
  distance_m: number;
  track: TrackPoint[] | null;
  notes: string;
};
export type FoodEntryRow = {
  legacy_id: string;
  day: string;
  meal: EntryMeal;
  name: string;
  food_legacy_id: string | null;
  base_food_name: string | null;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};
export type BodyRow = {
  legacy_id: string;
  measured_on: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  hip_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  skinfolds: (Partial<Record<SkinfoldSite, number>> & { sum: number }) | null;
  notes: string | null;
};
export type MealMarkRow = { day: string; meal: Meal; status: Mark };

export type ImportRows = {
  exercises: ExerciseRow[];
  foods: FoodRow[];
  routines: RoutineRow[];
  workouts: WorkoutRow[];
  activities: ActivityRow[];
  food_entries: FoodEntryRow[];
  body: BodyRow[];
  meal_marks: MealMarkRow[];
};
export type ImportKind = keyof ImportRows;

/** Orden de importación: primero lo que otros registros referencian (ejercicios, alimentos). */
export const IMPORT_ORDER: readonly ImportKind[] = [
  "exercises",
  "foods",
  "routines",
  "workouts",
  "activities",
  "food_entries",
  "body",
  "meal_marks",
];

export type PlanMealRow = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  protein_min: number;
  items: string[];
  note: string | null;
};

export type SettingsImport = {
  goals: { kcal: number; protein: number; carbs: number; fat: number } | null;
  userSettings: {
    rest_default_seconds?: number;
    bell?: boolean;
    checkin_weight?: CheckinFreq;
    checkin_measures?: CheckinFreq;
  };
  mealPlan: { name: string; meals: Record<Meal, PlanMealRow> } | null;
};

export type ImportSummary = {
  workouts: number;
  foodEntries: number;
  foodDays: number;
  bodyMeasurements: number;
  activities: number;
  routines: number;
  customFoods: number;
  customExercises: number;
  mealMarks: number;
  hasMealPlan: boolean;
  hasGoals: boolean;
  /** Registros del archivo que no se pueden importar (datos incompletos o fuera de rango). */
  skipped: number;
  /** El archivo trae PIN local: se avisa de que no se importa. */
  hadPin: boolean;
};

export type ImportPlan = { rows: ImportRows; settings: SettingsImport; summary: ImportSummary };

// ─────────────────────────────────────────────
// Ayudas
// ─────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Número finito (acepta "12,5" como en el v1) o null. */
function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim()) {
    const n = Number.parseFloat(v.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Número dentro de [lo, hi] redondeado, o 0 si no lo es (macros, kg…). */
function bounded(v: unknown, hi: number, d = 2): number {
  const n = num(v);
  return n == null || n < 0 ? 0 : round(Math.min(n, hi), d);
}
/** Medida opcional: > 0 y ≤ máximo; si no, null. */
function measure(v: unknown, max: number, d: number): number | null {
  const n = num(v);
  return n != null && n > 0 && n <= max ? round(n, d) : null;
}
function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
const optText = (v: unknown, max: number) => text(v, max) || null;
function id(v: unknown): string | null {
  if (typeof v === "string" && v.trim()) return v.trim().slice(0, 100);
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
}
function isoDate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  if (d.getUTCFullYear() < 1990 || d.getUTCFullYear() > 2100) return null;
  return d.toISOString();
}
const maxOf = (key: string) => MEASURES.find((m) => m.key === key)!.max;

function exerciseRef(exId: unknown): ExerciseRef {
  const v = id(exId);
  if (!v) return { exercise_slug: null, exercise_legacy_id: null };
  return v.startsWith("c-") ? { exercise_slug: null, exercise_legacy_id: v } : { exercise_slug: v, exercise_legacy_id: null };
}

/** Máximo de puntos de un recorrido en v2. Si hay más, se reduce conservando inicio, fin y tramos. */
export const MAX_IMPORT_TRACK_POINTS = 15000;

export function thinTrack(points: TrackPoint[], max = MAX_IMPORT_TRACK_POINTS): TrackPoint[] {
  if (points.length <= max) return points;
  const step = Math.ceil(points.length / (max - 1));
  const out: TrackPoint[] = [];
  points.forEach((p, i) => {
    if (i === 0 || i === points.length - 1 || i % step === 0 || p[3]) out.push(p);
  });
  // Si hay muchísimas pausas, recorta lo que sobre (caso extremo).
  return out.length <= max ? out : out.slice(0, max - 1).concat([points[points.length - 1]!]);
}

// ─────────────────────────────────────────────
// Lectura del archivo
// ─────────────────────────────────────────────

export type ParseResult = { ok: true; plan: ImportPlan } | { ok: false; error: string };

/** Lee el texto del archivo exportado y prepara la importación (sin enviar nada). */
export function parseV1File(textContent: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(textContent);
  } catch {
    return { ok: false, error: "El archivo no es un JSON válido. Elige la copia descargada desde Pulso v1." };
  }
  if (!isObj(data) || !["settings", "workouts", "food", "body", "activities"].some((k) => k in data)) {
    return { ok: false, error: "Este archivo no parece una copia de Pulso v1." };
  }
  return { ok: true, plan: convertV1(data) };
}

/** Convierte la copia del v1 (ya parseada) a filas v2. Lo que no encaja se descarta y se cuenta. */
export function convertV1(data: Obj): ImportPlan {
  const settings = isObj(data.settings) ? data.settings : {};
  let skipped = 0;

  // Ejercicios propios (settings.exercises, ids "c-…")
  const exercises: ExerciseRow[] = [];
  const seenEx = new Set<string>();
  for (const e of arr(settings.exercises)) {
    const legacy = isObj(e) ? id(e.id) : null;
    const name = isObj(e) ? text(e.name, 200) : "";
    if (!legacy || !name || seenEx.has(legacy)) {
      skipped++;
      continue;
    }
    seenEx.add(legacy);
    exercises.push({ legacy_id: legacy, name, muscle_group: GROUP_MAP[text((e as Obj).group, 40)] ?? "core" });
  }

  // Alimentos propios (settings.foods, valores por 100 g)
  const foods: FoodRow[] = [];
  const seenFood = new Set<string>();
  for (const f of arr(settings.foods)) {
    const legacy = isObj(f) ? id(f.id) : null;
    const name = isObj(f) ? text(f.name, 200) : "";
    const kcal = isObj(f) ? num(f.kcal) : null;
    if (!isObj(f) || !legacy || !name || kcal == null || kcal < 0 || seenFood.has(legacy)) {
      skipped++;
      continue;
    }
    seenFood.add(legacy);
    const portion = num(f.portion);
    foods.push({
      legacy_id: legacy,
      name,
      kcal: round(Math.min(kcal, 9999), 2),
      protein: bounded(f.p, 1000),
      carbs: bounded(f.c, 1000),
      fat: bounded(f.f, 1000),
      portion_g: portion != null && portion > 0 ? round(Math.min(portion, 99999), 2) : null,
    });
  }

  // Rutinas
  const routines: RoutineRow[] = [];
  const seenRoutine = new Set<string>();
  for (const r of arr(settings.routines)) {
    const legacy = isObj(r) ? id(r.id) : null;
    if (!isObj(r) || !legacy || seenRoutine.has(legacy)) {
      skipped++;
      continue;
    }
    seenRoutine.add(legacy);
    const items: RoutineItemRow[] = [];
    for (const it of arr(r.items)) {
      if (!isObj(it)) continue;
      const ref = exerciseRef(it.exId);
      if (!ref.exercise_slug && !ref.exercise_legacy_id) continue;
      items.push({
        ...ref,
        position: items.length,
        sets: clamp(Math.round(num(it.sets) ?? 3), 1, 20),
        reps: text(it.reps, 40) || "8-12",
        rest_seconds: clamp(Math.round(num(it.rest) ?? 90), 0, 900),
        superset: optText(it.ss, 20),
        note: optText(it.note, 500),
        alternative: optText(it.alt, 200),
      });
    }
    routines.push({ legacy_id: legacy, name: text(r.name, 200) || "Rutina", items });
  }

  // Entrenos
  const workouts: WorkoutRow[] = [];
  const seenW = new Set<string>();
  for (const w of arr(data.workouts)) {
    const legacy = isObj(w) ? id(w.id) : null;
    const started = isObj(w) ? isoDate(w.date) : null;
    if (!isObj(w) || !legacy || !started || seenW.has(legacy)) {
      skipped++;
      continue;
    }
    seenW.add(legacy);
    const sets: WorkoutSetRow[] = [];
    arr(w.exercises).forEach((e, exPos) => {
      if (!isObj(e)) return;
      const ref = exerciseRef(e.exId);
      const name = text(e.name, 200) || ref.exercise_slug || "Ejercicio";
      arr(e.sets).forEach((s, i) => {
        if (!isObj(s)) return;
        const rpe = num(s.rpe);
        sets.push({
          ...ref,
          exercise_name: name,
          ex_position: exPos,
          set_index: i,
          kg: bounded(s.kg, 9999),
          reps: Math.round(bounded(s.reps, 100000, 0)),
          rpe: rpe != null && rpe >= 1 && rpe <= 10 ? round(rpe, 1) : null,
        });
      });
    });
    workouts.push({
      legacy_id: legacy,
      name: text(w.name, 200) || "Entreno libre",
      started_at: started,
      duration_seconds: clamp(Math.round(num(w.durationSec) ?? 0), 0, 7 * 86400),
      sets,
    });
  }

  // Actividades
  const activities: ActivityRow[] = [];
  const seenA = new Set<string>();
  for (const a of arr(data.activities)) {
    const legacy = isObj(a) ? id(a.id) : null;
    const started = isObj(a) ? isoDate(a.date) : null;
    if (!isObj(a) || !legacy || !started || seenA.has(legacy)) {
      skipped++;
      continue;
    }
    seenA.add(legacy);
    const raw = text(a.sport, 20);
    const sport: SportId = SPORT_MAP[raw] ?? (isSportId(raw) ? raw : "other");
    const track = thinTrack(parseTrack(a.track));
    activities.push({
      legacy_id: legacy,
      sport,
      started_at: started,
      duration_seconds: clamp(Math.round(num(a.durationSec) ?? 0), 0, 7 * 86400),
      distance_m: Math.round(bounded(a.distanceM, 2_000_000, 0)),
      track: track.length ? track : null,
      notes: text(a.notes, 1000),
    });
  }

  // Comidas: food {día: [entradas]}, sin las borradas (settings.delFood)
  const deleted = isObj(settings.delFood) ? settings.delFood : {};
  const food_entries: FoodEntryRow[] = [];
  const foodDays = new Set<string>();
  const seenE = new Set<string>();
  const food = isObj(data.food) ? data.food : {};
  for (const [day, list] of Object.entries(food)) {
    if (!isDayKey(day)) {
      skipped += arr(list).length;
      continue;
    }
    arr(list).forEach((e, i) => {
      const meal = isObj(e) ? MEAL_MAP[text(e.meal, 20)] : undefined;
      const kcal = isObj(e) ? num(e.kcal) : null;
      if (!isObj(e) || !meal || kcal == null || kcal < 0) {
        skipped++;
        return;
      }
      const eid = id(e.id);
      if (eid && deleted[eid]) return;
      // Entradas muy antiguas sin id: uno estable a partir del día y la posición.
      const legacy = eid ?? `${day}#${i}`;
      if (seenE.has(legacy)) return;
      seenE.add(legacy);
      const foodId = id(e.foodId);
      const baseIdx = foodId && /^b\d+$/.test(foodId) ? Number(foodId.slice(1)) : -1;
      food_entries.push({
        legacy_id: legacy,
        day,
        meal,
        name: text(e.name, 200) || "Añadido rápido",
        food_legacy_id: foodId && baseIdx < 0 ? foodId : null,
        base_food_name: V1_BASE_FOOD_NAMES[baseIdx] ?? null,
        grams: bounded(e.grams, 99999),
        kcal: round(Math.min(kcal, 99999), 2),
        protein: bounded(e.p, 9999),
        carbs: bounded(e.c, 9999),
        fat: bounded(e.f, 9999),
      });
      foodDays.add(day);
    });
  }

  // Cuerpo
  const body: BodyRow[] = [];
  const seenB = new Set<string>();
  arr(data.body).forEach((b, i) => {
    const date = isObj(b) && typeof b.date === "string" ? b.date.slice(0, 10) : "";
    if (!isObj(b) || !isDayKey(date)) {
      skipped++;
      return;
    }
    const legacy = id(b.id) ?? `${date}#${i}`;
    if (seenB.has(legacy)) return;
    const folds: Partial<Record<SkinfoldSite, number>> = {};
    for (const [k, site] of Object.entries(SKINFOLD_MAP)) {
      const v = measure(b[k], 100, 1);
      if (v != null) folds[site] = v;
    }
    const sum = skinfoldSum(folds);
    const muscle = measure(b.muscle, 100, 1);
    const row: BodyRow = {
      legacy_id: legacy,
      measured_on: date,
      weight_kg: measure(b.weight, maxOf("weight"), 2),
      body_fat_pct: measure(b.fat, maxOf("fat"), 1),
      waist_cm: measure(b.waist, maxOf("waist"), 1),
      chest_cm: measure(b.chest, maxOf("chest"), 1),
      hip_cm: measure(b.hip, maxOf("hip"), 1),
      arm_cm: measure(b.arm, maxOf("arm"), 1),
      thigh_cm: measure(b.thigh, maxOf("thigh"), 1),
      skinfolds: sum == null ? null : { ...folds, sum },
      // v2 no tiene columna de masa muscular: se conserva como nota.
      notes: muscle != null ? `Masa muscular: ${String(muscle).replace(".", ",")} %` : null,
    };
    const hasData =
      [row.weight_kg, row.body_fat_pct, row.waist_cm, row.chest_cm, row.hip_cm, row.arm_cm, row.thigh_cm].some((v) => v != null) ||
      row.skinfolds != null ||
      row.notes != null;
    if (!hasData) {
      skipped++;
      return;
    }
    seenB.add(legacy);
    body.push(row);
  });

  // Marcas de adherencia: settings.adh {día: {toma: estado}}
  const meal_marks: MealMarkRow[] = [];
  const adh = isObj(settings.adh) ? settings.adh : {};
  for (const [day, marks] of Object.entries(adh)) {
    if (!isDayKey(day) || !isObj(marks)) continue;
    for (const [m, st] of Object.entries(marks)) {
      const meal = PLAN_MEAL_MAP[m];
      const status = typeof st === "string" ? MARK_MAP[st] : undefined;
      if (meal && status) meal_marks.push({ day, meal, status });
    }
  }

  // Objetivos, ajustes y plan por comidas
  const g = isObj(settings.goals) ? settings.goals : null;
  const goalKcal = g ? num(g.kcal) : null;
  const goals =
    g && goalKcal != null && goalKcal > 0
      ? {
          kcal: Math.round(Math.min(goalKcal, 20000)),
          protein: Math.round(bounded(g.p, 2000)),
          carbs: Math.round(bounded(g.c, 2000)),
          fat: Math.round(bounded(g.f, 2000)),
        }
      : null;

  const userSettings: SettingsImport["userSettings"] = {};
  const rest = num(settings.rest);
  if (rest != null) userSettings.rest_default_seconds = clamp(Math.round(rest), 0, 900);
  if ("bell" in settings) userSettings.bell = settings.bell !== false;
  const cw = CHECKIN_MAP[text(settings.checkinW, 20) || text(settings.checkin, 20)];
  if (cw) userSettings.checkin_weight = cw;
  const cm = CHECKIN_MAP[text(settings.checkinM, 20)];
  if (cm) userSettings.checkin_measures = cm;

  let mealPlan: SettingsImport["mealPlan"] = null;
  if (isObj(settings.mealPlan)) {
    const mp = settings.mealPlan;
    const meals = {} as Record<Meal, PlanMealRow>;
    let complete = true;
    for (const [v1, meal] of Object.entries(PLAN_MEAL_MAP)) {
      const x = mp[v1];
      const kcal = isObj(x) ? num(x.kcal) : null;
      if (!isObj(x) || kcal == null || kcal <= 0) {
        complete = false;
        break;
      }
      meals[meal] = {
        kcal: Math.round(Math.min(kcal, 20000)),
        protein: Math.round(bounded(x.p, 2000)),
        carbs: Math.round(bounded(x.c, 2000)),
        fat: Math.round(bounded(x.f, 2000)),
        protein_min: Math.round(bounded(x.pMin, 2000)),
        items: arr(x.items)
          .map((s) => text(s, 300))
          .filter(Boolean)
          .slice(0, 50),
        note: optText(x.note, 1000),
      };
    }
    if (complete) mealPlan = { name: text(settings.planName, 100) || "Mi plan", meals };
  }

  const rows: ImportRows = { exercises, foods, routines, workouts, activities, food_entries, body, meal_marks };
  return {
    rows,
    settings: { goals, userSettings, mealPlan },
    summary: {
      workouts: workouts.length,
      foodEntries: food_entries.length,
      foodDays: foodDays.size,
      bodyMeasurements: body.length,
      activities: activities.length,
      routines: routines.length,
      customFoods: foods.length,
      customExercises: exercises.length,
      mealMarks: meal_marks.length,
      hasMealPlan: mealPlan != null,
      hasGoals: goals != null,
      skipped,
      hadPin: isObj(settings.profile),
    },
  };
}

// ─────────────────────────────────────────────
// Lotes
// ─────────────────────────────────────────────

export type ImportBatch = { [K in ImportKind]: { kind: K; rows: ImportRows[K] } }[ImportKind];

/** Filas por lote según el tipo (los entrenos y actividades pesan más). */
export const BATCH_SIZE: Record<ImportKind, number> = {
  exercises: 200,
  foods: 200,
  routines: 25,
  workouts: 25,
  activities: 10,
  food_entries: 300,
  body: 200,
  meal_marks: 500,
};

/** Tamaño máximo aproximado de un lote en caracteres JSON (el límite de las server actions es 2 MB). */
export const MAX_BATCH_CHARS = 1_000_000;

/** Parte las filas en lotes ordenados por dependencias, sin pasar del número de filas ni del tamaño. */
export function buildBatches(rows: ImportRows): ImportBatch[] {
  const out: ImportBatch[] = [];
  for (const kind of IMPORT_ORDER) {
    const list = rows[kind] as unknown[];
    let cur: unknown[] = [];
    let chars = 0;
    for (const row of list) {
      const size = JSON.stringify(row).length;
      if (cur.length && (cur.length >= BATCH_SIZE[kind] || chars + size > MAX_BATCH_CHARS)) {
        out.push({ kind, rows: cur } as ImportBatch);
        cur = [];
        chars = 0;
      }
      cur.push(row);
      chars += size;
    }
    if (cur.length) out.push({ kind, rows: cur } as ImportBatch);
  }
  return out;
}
