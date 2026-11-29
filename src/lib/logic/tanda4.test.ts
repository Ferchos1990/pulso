import { describe, expect, it } from "vitest";
import { dailyWeights, lastMeasure, movingAverage7, movingAverageSeries, weightTrend, type BodyEntry } from "./body";
import { optionLabel, optionsToJson, optionTotals, parseOptions } from "./meal-options";
import { parseOffProduct } from "./nutrition";
import { applyDayChange } from "./optimistic";
import { buildDraft, draftToPayload } from "./session";
import { suggestProgression } from "./training";
import { weeklySummary, weeklyWeightChanges, type WeekRow } from "./weekly-summary";

let n = 0;
const entry = (date: string, v: Partial<BodyEntry> = {}): BodyEntry => ({
  id: String(++n).padStart(4, "0"),
  date,
  weight: null,
  fat: null,
  waist: null,
  chest: null,
  hip: null,
  arm: null,
  thigh: null,
  skinfolds: {},
  sum: null,
  ...v,
});

describe("peso: media móvil de 7 días", () => {
  const entries = [
    entry("2026-11-01", { weight: 80 }),
    entry("2026-11-01", { weight: 81 }), // dos registros el mismo día: media 80,5
    entry("2026-11-03", { weight: 80 }),
    entry("2026-11-08", { weight: 79 }),
    entry("2026-11-10", { weight: 79.4 }),
    entry("2026-11-05", { waist: 90 }),
  ];

  it("un peso por día (media si hay varios)", () => {
    expect(dailyWeights(entries)).toEqual([
      { date: "2026-11-01", weight: 80.5 },
      { date: "2026-11-03", weight: 80 },
      { date: "2026-11-08", weight: 79 },
      { date: "2026-11-10", weight: 79.4 },
    ]);
  });

  it("media de los días con peso en los 7 días que acaban ese día", () => {
    const d = dailyWeights(entries);
    expect(movingAverage7(d, "2026-11-03")).toBe(80.25);
    expect(movingAverage7(d, "2026-11-08")).toBe(79.5); // 3 y 8
    expect(movingAverage7(d, "2026-11-10")).toBe(79.2); // 8 y 10
    expect(movingAverage7(d, "2026-10-20")).toBeNull();
  });

  it("serie para dibujar junto a los registros", () => {
    expect(movingAverageSeries(entries, ["2026-11-01", "2026-11-10"])).toEqual([80.5, 79.2]);
  });

  it("la variación se calcula sobre la media, no sobre un día suelto", () => {
    const t = weightTrend(entries);
    expect(t.last).toEqual({ date: "2026-11-10", weight: 79.4, average: 79.2 });
    expect(t.change7).toBe(-1); // 79,2 − media del día 3 (80,25) = −1,05
    expect(t.change30).toBeNull();
    expect(weightTrend([]).last).toBeNull();
  });

  it("último valor de cintura con su cambio", () => {
    expect(lastMeasure(entries, "waist")).toEqual({ date: "2026-11-05", value: 90, change: null });
    expect(lastMeasure([...entries, entry("2026-11-12", { waist: 88.5 })], "waist")).toEqual({ date: "2026-11-12", value: 88.5, change: -1.5 });
  });
});

describe("semana de descarga", () => {
  const easy = [
    { kg: 60, reps: 10, rpe: 6 },
    { kg: 60, reps: 10, rpe: 6 },
  ];
  it("fuera de descarga, con RPE bajo propone subir", () => {
    expect(suggestProgression(easy, "8-10")?.kind).toBe("increase");
  });
  it("en descarga nunca propone subir peso", () => {
    const s = suggestProgression(easy, "8-10", { deload: true });
    expect(s?.kind).toBe("deload");
    expect(s?.message).toContain("no subas peso");
    expect(suggestProgression([{ kg: 60, reps: 12, rpe: 7 }], "8-10", { deload: true })?.kind).toBe("deload");
  });
  it("en descarga, si hubo fallo real, sigue diciendo que baje", () => {
    expect(suggestProgression([{ kg: 60, reps: 5, rpe: 10 }], "8-10", { deload: true })?.kind).toBe("lower");
  });
  it("el borrador lleva la marca y la usa al construir la sugerencia", () => {
    const d = buildDraft({
      name: "Pierna",
      routineId: null,
      items: [{ exerciseId: "e1", name: "Sentadilla", sets: 2, reps: "8-10", restSeconds: 90 }],
      lastSets: { e1: easy },
      deload: true,
    });
    expect(d.deload).toBe(true);
    expect(d.exercises[0]!.tip).toContain("Semana de descarga");
  });
});

describe("entreno sin conexión: referencia del teléfono", () => {
  const base = buildDraft({ name: "Libre", routineId: null, items: [{ exerciseId: "e1", name: "Press", sets: 1, reps: "8-10", restSeconds: 60 }], lastSets: {}, now: 0 });
  base.exercises[0]!.sets[0] = { ...base.exercises[0]!.sets[0]!, kg: "50", reps: "8", done: true };

  it("un entreno nuevo envía su clientRef", () => {
    const r = draftToPayload({ ...base, ref: "11111111-1111-4111-8111-111111111111" }, 60_000);
    expect(r.ok && r.payload.clientRef).toBe("11111111-1111-4111-8111-111111111111");
  });
  it("una edición no la envía (no puede duplicarse)", () => {
    const r = draftToPayload({ ...base, ref: "x", editId: "22222222-2222-4222-8222-222222222222" }, 60_000);
    expect(r.ok && "clientRef" in r.payload).toBe(false);
  });
});

describe("opciones del plan", () => {
  const raw = [
    {
      name: "",
      foods: [
        { food_id: "f1", name: "Avena", grams: 60, kcal: 233, protein: 8, carbs: 40, fat: 4 },
        { food_id: null, name: "Leche", grams: 250, kcal: 115, protein: 8.5, carbs: 12, fat: 3.8 },
      ],
    },
    { name: "Tostadas", foods: [] }, // sin alimentos: se descarta
    "basura",
  ];

  it("lee lo guardado sin fiarse de la forma", () => {
    const o = parseOptions(raw);
    expect(o).toHaveLength(1);
    expect(o[0]!.foods[0]).toEqual({ foodId: "f1", name: "Avena", grams: 60, kcal: 233, protein: 8, carbs: 40, fat: 4 });
    expect(parseOptions(null)).toEqual([]);
  });

  it("totales y nombre de la opción", () => {
    const o = parseOptions(raw)[0]!;
    expect(optionTotals(o)).toEqual({ kcal: 348, protein: 16.5, carbs: 52, fat: 7.8 });
    expect(optionLabel("breakfast", 1, o)).toBe("Desayuno · Opción 2");
    expect(optionLabel("dinner", 0, { name: "Ligera" })).toBe("Ligera");
  });

  it("ida y vuelta a jsonb", () => {
    const o = parseOptions(raw);
    expect(parseOptions(optionsToJson(o))).toEqual(o);
  });

  it("anotar una opción añade todos sus alimentos a la vez (optimista)", () => {
    const s = applyDayChange(
      { entries: [], marks: {} },
      {
        t: "addMany",
        entries: [
          { id: "a", meal: "breakfast", name: "Avena", foodId: null, grams: 60, kcal: 233, protein: 8, carbs: 40, fat: 4 },
          { id: "b", meal: "breakfast", name: "Leche", foodId: null, grams: 250, kcal: 115, protein: 8.5, carbs: 12, fat: 3.8 },
        ],
      },
    );
    expect(s.entries).toHaveLength(2);
    expect(s.entries.every((e) => (e as { pending?: boolean }).pending)).toBe(true);
  });
});

describe("Open Food Facts", () => {
  it("valores por 100 g, nombre en español y marca", () => {
    const p = parseOffProduct({
      product: {
        product_name: "Natural yogurt",
        product_name_es: "Yogur natural",
        brands: "Marca, Otra",
        serving_quantity: 125,
        nutriments: { "energy-kcal_100g": 61.4, proteins_100g: 3.5, carbohydrates_100g: "4,7", fat_100g: 3.2 },
      },
    });
    expect(p).toEqual({ name: "Yogur natural (Marca)", kcal: 61, protein: 3.5, carbs: 4.7, fat: 3.2, portion: 125 });
  });
  it("si solo hay kJ, los pasa a kcal", () => {
    expect(parseOffProduct({ product: { product_name: "X", nutriments: { "energy-kj_100g": 418.4 } } })?.kcal).toBe(100);
  });
  it("sin calorías o sin producto: null", () => {
    expect(parseOffProduct({ product: { product_name: "X", nutriments: {} } })).toBeNull();
    expect(parseOffProduct({ status: 0 })).toBeNull();
    expect(parseOffProduct(null)).toBeNull();
  });
});

describe("resumen semanal", () => {
  const week = (i: number, v: Partial<WeekRow>): WeekRow => ({
    from: `2026-10-${String(5 + 7 * i).padStart(2, "0")}`,
    label: `w${i}`,
    title: `Semana ${i}`,
    workouts: 0,
    activities: 0,
    minutes: 0,
    adherence: null,
    mealsDone: 0,
    mealsTotal: 0,
    kcalIn: null,
    kcalOut: null,
    weight: null,
    waist: null,
    ...v,
  });
  const rows = [
    week(0, { weight: 80, adherence: 70, mealsDone: 14, mealsTotal: 20, kcalIn: 2300, kcalOut: 200, waist: 90 }),
    week(1, { weight: 80.2, adherence: 60, mealsDone: 12, mealsTotal: 20, kcalIn: 2400, kcalOut: 250 }),
    week(2, { weight: 79.8, adherence: 85, mealsDone: 17, mealsTotal: 20, kcalIn: 2100, kcalOut: 300 }),
    week(3, {
      workouts: 3,
      activities: 1,
      minutes: 230,
      weight: 79.4,
      adherence: 90,
      mealsDone: 18,
      mealsTotal: 20,
      kcalIn: 2050,
      kcalOut: 320,
      waist: 88.5,
    }),
  ];

  it("frases sencillas de la semana pasada", () => {
    const s = weeklySummary(rows, { adherenceTarget: 80, kcalGoal: 2100 });
    expect(s.sentences).toEqual([
      "Entrenaste en el gimnasio 3 veces y sumaste 1 actividad (3 h 50 min en total).",
      "Cumpliste el 90 % de las comidas del plan (18 de 20): llegaste a tu objetivo del 80 %.",
      "Comiste de media 2050 kcal al día (objetivo: 2100).",
      "Tu peso medio (media de 7 días) fue de 79,4 kg, 0,4 kg menos que la semana anterior.",
      "Cintura: 88,5 cm (−1,5 cm desde la anterior medida).",
    ]);
  });

  it("peso frente a cumplimiento y kcal consumidas frente a gastadas", () => {
    expect(weeklyWeightChanges(rows)).toEqual([null, 0.2, -0.4, -0.4]);
    const s = weeklySummary(rows, { adherenceTarget: 80, kcalGoal: null });
    expect(s.weightVsAdherence).toBe(
      "En las últimas 4 semanas, cuando cumpliste el plan (80 % o más) tu peso medio bajó 0,4 kg por semana; en las demás, subió 0,2 kg por semana.",
    );
    expect(s.kcalInOut).toContain("La semana pasada comiste de media 2050 kcal al día y con el ejercicio gastaste unas 320.");
  });

  it("el profesional lo lee en tercera persona y sin los bloques no compartidos", () => {
    const pro = rows.map((r) => ({ ...r, adherence: null, kcalIn: null, mealsDone: 0, mealsTotal: 0 }));
    const s = weeklySummary(pro, { adherenceTarget: 80, kcalGoal: null, voice: "client" });
    expect(s.sentences[0]).toBe("Entrenó en el gimnasio 3 veces y sumó 1 actividad (3 h 50 min en total).");
    expect(s.sentences.join(" ")).not.toMatch(/comidas|kcal/);
    expect(s.sentences).toContain("Su peso medio (media de 7 días) fue de 79,4 kg, 0,4 kg menos que la semana anterior.");
  });

  it("sin nada registrado", () => {
    const s = weeklySummary([week(0, { workouts: 0, activities: 0 })], { adherenceTarget: 80, kcalGoal: null });
    expect(s.sentences).toEqual(["No registraste entrenos ni actividades."]);
    expect(s.kcalInOut).toBeNull();
  });
});
