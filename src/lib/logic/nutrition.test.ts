import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  isDayKey,
  startOfMonthKey,
  startOfWeekKey,
  weekdayIndex,
} from "./dates";
import {
  adherenceStats,
  balanceTooHigh,
  dailyBars,
  evaluateDay,
  evaluateMeal,
  macrosForGrams,
  mealTarget,
  normalizeName,
  filterFoods,
  DEFICIT_TOO_LOW,
  goalRuleText,
  isGoalType,
  isFoodCategory,
  per100FromBase,
  per100FromEntry,
  periodRange,
  periodSummary,
  splitGoal,
  toMark,
  weekRemaining,
  yearBars,
  type DayData,
  type EntryLike,
  type Goals,
  type Mark,
  type MealPlan,
} from "./nutrition";

/** Marca «Libre» guardada antes de la tanda 5 (ya no es una marca válida). */
const LEGACY_FREE = "free" as unknown as Mark;

const goals: Goals = { kcal: 2000, protein: 150, carbs: 200, fat: 70 };
// Reparto automático: desayuno 400 kcal / 30 g (mín. 21), comida y cena 800 kcal / 60 g (mín. 42).

const e = (meal: EntryLike["meal"], kcal: number, protein: number, carbs = 0, fat = 0): EntryLike => ({
  meal,
  kcal,
  protein,
  carbs,
  fat,
});

/** Día que cumple: 400 + 800 + 800 kcal con proteína suficiente. */
const goodDay = (): DayData => ({
  entries: [e("breakfast", 400, 30), e("lunch", 800, 60), e("dinner", 800, 60)],
  marks: {},
});

describe("fechas de calendario", () => {
  it("valida días", () => {
    expect(isDayKey("2026-11-28")).toBe(true);
    expect(isDayKey("2026-02-30")).toBe(false);
    expect(isDayKey("hoy")).toBe(false);
  });
  it("la semana empieza en lunes", () => {
    expect(weekdayIndex("2026-11-30")).toBe(0); // lunes
    expect(weekdayIndex("2026-11-29")).toBe(6); // domingo
    expect(startOfWeekKey("2026-11-29")).toBe("2026-11-23");
    expect(startOfWeekKey("2026-11-30")).toBe("2026-11-30");
  });
  it("cambio de mes y de año", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(startOfMonthKey("2026-01-15", -1)).toBe("2025-12-01");
    expect(daysBetween("2026-11-28", "2026-12-02")).toEqual(["2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("el cambio de hora no descuadra los días", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(daysBetween("2026-10-24", "2026-10-27")).toHaveLength(3);
  });
});

describe("mealTarget", () => {
  it("sin plan reparte 20/40/40 con mínimo de proteína del 70 %", () => {
    expect(mealTarget("breakfast", goals)).toEqual({ kcal: 400, protein: 30, carbs: 40, fat: 14, proteinMin: 21, auto: true });
    expect(mealTarget("lunch", goals)).toMatchObject({ kcal: 800, protein: 60, proteinMin: 42, auto: true });
    expect(splitGoal("dinner", goals)).toEqual({ kcal: 800, protein: 60, carbs: 80, fat: 28, proteinMin: 42 });
  });
  it("usa el plan si la toma tiene kcal", () => {
    const plan: MealPlan = { lunch: { kcal: 900, protein: 50, carbs: 90, fat: 30, proteinMin: 40 } };
    expect(mealTarget("lunch", goals, plan)).toEqual({ kcal: 900, protein: 50, carbs: 90, fat: 30, proteinMin: 40, auto: false });
    expect(mealTarget("dinner", goals, plan).auto).toBe(true);
  });
  it("una toma del plan con 0 kcal usa el reparto", () => {
    const plan: MealPlan = { lunch: { kcal: 0, protein: 0, carbs: 0, fat: 0, proteinMin: 0 } };
    expect(mealTarget("lunch", goals, plan).kcal).toBe(800);
  });
});

describe("evaluateMeal (mealRaw)", () => {
  const tg = mealTarget("lunch", goals); // 800 kcal, mín. 42 g

  it("sin alimentos ni marca no tiene estado", () => {
    const r = evaluateMeal([], tg);
    expect(r.status).toBeNull();
    expect(r.auto).toBeNull();
  });
  it("cumple entre 70 % y 115 % con proteína", () => {
    expect(evaluateMeal([e("lunch", 800, 50)], tg)).toMatchObject({ status: "ok", why: "Dentro del objetivo" });
    expect(evaluateMeal([e("lunch", 919, 50)], tg).status).toBe("ok"); // justo por debajo del 115 %
    expect(evaluateMeal([e("lunch", 560, 50)], tg).status).toBe("ok"); // 70 % justo
  });
  it("te pasaste (> 115 %)", () => {
    expect(evaluateMeal([e("lunch", 600, 30), e("lunch", 400, 30)], tg)).toMatchObject({
      status: "no",
      why: "Te pasaste 200 kcal",
    });
  });
  it("falta proteína (se comprueba antes que quedarse corto)", () => {
    expect(evaluateMeal([e("lunch", 300, 10)], tg)).toMatchObject({
      status: "no",
      why: "Falta proteína: 10 g de 42 g mínimo",
    });
  });
  it("te quedaste corto (< 70 %)", () => {
    expect(evaluateMeal([e("lunch", 500, 45)], tg)).toMatchObject({
      status: "no",
      why: "Te quedaste corto: 500 de 800 kcal",
    });
  });
  it("la marca manual manda sobre el cálculo", () => {
    const r = evaluateMeal([e("lunch", 1500, 10)], tg, "ok");
    expect(r.auto).toBe("no");
    expect(r.status).toBe("ok");
    expect(evaluateMeal([], tg, "fast").status).toBe("fast");
  });
});

describe("evaluateDay (dayEval + compensación)", () => {
  it("día vacío: sin estado", () => {
    expect(evaluateDay({ entries: [], marks: {} }, goals).status).toBeNull();
  });
  it("en curso si falta alguna toma", () => {
    const d = evaluateDay({ entries: [e("breakfast", 400, 30)], marks: {} }, goals);
    expect(d.status).toBe("open");
    expect(d.complete).toBe(false);
    expect(evaluateDay({ entries: [], marks: { lunch: "fast" } }, goals).status).toBe("open");
  });
  it("dentro del objetivo", () => {
    const d = evaluateDay(goodDay(), goals);
    expect(d.status).toBe("ok");
    expect(d.why).toBe("2000 de 2000 kcal · proteína 150 g");
  });
  it("una marca «Libre» antigua cuenta como sin marca (tanda 5)", () => {
    const d = evaluateDay({ entries: [e("breakfast", 400, 30), e("lunch", 3000, 60)], marks: { dinner: LEGACY_FREE } }, goals);
    expect(d.status).toBe("open");
    expect(d.meals.dinner.mark).toBeNull();
    expect(d.meals.dinner.status).toBeNull();
    // Con alimentos en la toma, se aplica el cálculo automático.
    const d2 = evaluateDay({ ...goodDay(), marks: { dinner: LEGACY_FREE } }, goals);
    expect(d2.status).toBe("ok");
    expect(d2.meals.dinner.status).toBe("ok");
  });
  it("fuera por exceso (> 110 %)", () => {
    const d = evaluateDay({ ...goodDay(), entries: [...goodDay().entries, e("snack", 300, 0)] }, goals);
    expect(d.status).toBe("no");
    expect(d.why).toBe("+300 kcal sobre el objetivo diario");
  });
  it("fuera por defecto (< 80 %) salvo ayuno", () => {
    const short: DayData = { entries: [e("lunch", 800, 70), e("dinner", 700, 70)], marks: { breakfast: "no" } };
    expect(evaluateDay(short, goals)).toMatchObject({ status: "no", why: "500 kcal por debajo del objetivo diario" });
    const fasted: DayData = { ...short, marks: { breakfast: "fast" } };
    expect(evaluateDay(fasted, goals).status).toBe("ok");
  });
  it("fuera por proteína (< 85 %)", () => {
    const d = evaluateDay(
      { entries: [e("breakfast", 400, 20), e("lunch", 800, 50), e("dinner", 800, 50)], marks: {} },
      goals,
    );
    expect(d).toMatchObject({ status: "no", why: "Proteína del día: 120 de 150 g" });
  });
  it("compensación: la toma que no cumplía sola pasa a compensada si el día cumple", () => {
    // Desayuno corto (200 kcal) y cena alta (1000 kcal, 115 % = 920 → se pasa); el día suma 2000.
    const d = evaluateDay(
      { entries: [e("breakfast", 200, 25), e("lunch", 800, 60), e("dinner", 1000, 65)], marks: {} },
      goals,
    );
    expect(d.status).toBe("ok");
    expect(d.meals.breakfast.status).toBe("comp");
    expect(d.meals.breakfast.why).toBe("Te quedaste corto: 200 de 400 kcal, compensado en el día");
    expect(d.meals.dinner.status).toBe("comp");
    expect(d.meals.lunch.status).toBe("ok");
  });
  it("no compensa las tomas con marca manual ni si el día está fuera", () => {
    const marked = evaluateDay(
      { entries: [e("breakfast", 200, 25), e("lunch", 800, 60), e("dinner", 1000, 65)], marks: { breakfast: "no" } },
      goals,
    );
    expect(marked.meals.breakfast.status).toBe("no");
    const out = evaluateDay(
      { entries: [e("breakfast", 200, 25), e("lunch", 800, 60), e("dinner", 1400, 65)], marks: {} },
      goals,
    );
    expect(out.status).toBe("no");
    expect(out.meals.dinner.status).toBe("no");
  });
});

describe("adherenceStats (sin comidas libres desde la tanda 5)", () => {
  it("ok + ayuno + compensadas cuentan; total = cumplidas + no cumplidas", () => {
    const days = [
      evaluateDay({ entries: [e("breakfast", 200, 25), e("lunch", 800, 60), e("dinner", 1000, 65)], marks: {} }, goals),
      evaluateDay({ entries: [], marks: { breakfast: "fast", lunch: "no", dinner: "ok" } }, goals),
    ];
    expect(adherenceStats(days)).toEqual({ ok: 5, no: 1, total: 6, done: 5, pct: 83 });
  });
  it("las marcas «Libre» antiguas no cuentan ni suman al total", () => {
    const day: DayData = { entries: [], marks: { breakfast: "ok", lunch: LEGACY_FREE, dinner: LEGACY_FREE } };
    expect(adherenceStats([evaluateDay(day, goals)])).toEqual({ ok: 1, no: 0, total: 1, done: 1, pct: 100 });
  });
  it("sin tomas con estado: pct nulo", () => {
    expect(adherenceStats([evaluateDay({ entries: [], marks: {} }, goals)]).pct).toBeNull();
  });
});

describe("toMark", () => {
  it("solo acepta ok, fast y no", () => {
    expect(toMark("ok")).toBe("ok");
    expect(toMark("fast")).toBe("fast");
    expect(toMark("no")).toBe("no");
    expect(toMark("free")).toBeNull();
    expect(toMark(null)).toBeNull();
  });
});

describe("periodRange", () => {
  const today = "2026-11-28"; // sábado
  it("semana actual, pasada y anteriores", () => {
    expect(periodRange("week", 0, today)).toMatchObject({ from: "2026-11-23", to: "2026-11-30", label: "Esta semana", current: true });
    expect(periodRange("week", -1, today)).toMatchObject({ from: "2026-11-16", label: "Semana pasada", current: false });
    expect(periodRange("week", -2, today).label).toBe("9 nov – 15 nov");
  });
  it("no permite periodos futuros", () => {
    expect(periodRange("week", 3, today).from).toBe("2026-11-23");
  });
  it("mes y año", () => {
    expect(periodRange("month", 0, today)).toMatchObject({ from: "2026-11-01", to: "2026-12-01", label: "noviembre de 2026" });
    expect(periodRange("month", -11, today)).toMatchObject({ from: "2025-12-01", to: "2026-01-01" });
    expect(periodRange("year", -1, today)).toMatchObject({ from: "2025-01-01", to: "2026-01-01", label: "2025" });
  });
});

describe("periodSummary (periodSum)", () => {
  const today = "2026-11-26"; // jueves
  const week = periodRange("week", 0, today); // 23–29 nov
  const data: Record<string, DayData> = {
    "2026-11-23": goodDay(), // dentro
    "2026-11-24": { entries: [...goodDay().entries, e("snack", 500, 0)], marks: {} }, // fuera +500
    "2026-11-25": { entries: [e("breakfast", 400, 30), e("lunch", 1200, 60)], marks: { dinner: LEGACY_FREE } }, // «Libre» antigua → en curso
    "2026-11-26": { entries: [e("breakfast", 300, 30)], marks: {} }, // en curso
  };
  const s = periodSummary({ from: week.from, to: week.to, today, data, goals });

  it("solo cuenta días hasta hoy", () => {
    expect(s.days).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26"]);
  });
  it("días en objetivo: dentro / (dentro + fuera); los incompletos no cuentan", () => {
    expect([s.ok, s.no, s.open]).toEqual([1, 1, 2]);
    expect(s.dayPct).toBe(50);
  });
  it("balance solo de días completos", () => {
    // 0 + 500
    expect(s.balance).toBe(500);
    expect(s.balanceDays).toBe(2);
    expect(balanceTooHigh(s, goals)).toBe(true);
  });
  it("media diaria de los días con registros", () => {
    expect(s.n).toBe(4);
    expect(s.avg?.kcal).toBe((2000 + 2500 + 1600 + 300) / 4);
  });
  it("cumplimiento de comidas del periodo", () => {
    // Lunes 3 ok; martes 3 ok (cada toma cumple sola aunque el día esté fuera);
    // miércoles desayuno ok, comida «no» (se pasa), cena sin estado; jueves desayuno ok.
    expect(s.meals).toMatchObject({ ok: 8, no: 1, total: 9, done: 8, pct: 89 });
  });
  it("barras con colores por estado", () => {
    expect(dailyBars(s, "week").map((b) => [b.label, b.kcal, b.tone])).toEqual([
      ["L", 2000, "ok"],
      ["M", 2500, "no"],
      ["X", 1600, "none"],
      ["J", 300, "none"],
    ]);
  });
  it("año: media mensual", () => {
    const bars = yearBars({ today, data, goals }, 2026);
    expect(bars).toHaveLength(12);
    expect(bars[10]).toMatchObject({ label: "N", kcal: 1600, tone: "ok" });
    expect(bars[0]).toMatchObject({ kcal: 0, tone: "none" });
  });
});

describe("weekRemaining (kcal para cerrar la semana)", () => {
  it("hoy aún abierto: cuenta hoy entre los días restantes y descuenta lo de hoy", () => {
    const today = "2026-11-25"; // miércoles
    const w = periodRange("week", 0, today);
    const data: Record<string, DayData> = {
      "2026-11-23": goodDay(),
      "2026-11-24": { entries: [...goodDay().entries, e("snack", 700, 0)], marks: {} }, // 2700
      "2026-11-25": { entries: [e("breakfast", 300, 30)], marks: {} },
    };
    const s = periodSummary({ from: w.from, to: w.to, today, data, goals });
    const r = weekRemaining(s, today, goals)!;
    // 2000 × (2 pasados + 5 restantes) − 4700 − 300 = 9000 para 5 días
    expect(r).toEqual({ left: 9000, days: 5, perDay: 1800, todayIncluded: true, warn: false });
  });
  it("hoy completo: no se cuenta hoy entre los restantes", () => {
    const today = "2026-11-24";
    const w = periodRange("week", 0, today);
    const data = { "2026-11-23": goodDay(), "2026-11-24": goodDay() };
    const s = periodSummary({ from: w.from, to: w.to, today, data, goals });
    expect(weekRemaining(s, today, goals)).toEqual({ left: 10000, days: 5, perDay: 2000, todayIncluded: false, warn: false });
  });
  it("avisa si la media que queda baja del 80 % del objetivo", () => {
    const today = "2026-11-28"; // sábado
    const w = periodRange("week", 0, today);
    const big = (): DayData => ({ entries: [...goodDay().entries, e("snack", 1500, 0)], marks: {} }); // 3500
    const data = Object.fromEntries(daysBetween("2026-11-23", "2026-11-28").map((k) => [k, big()]));
    const s = periodSummary({ from: w.from, to: w.to, today, data, goals });
    const r = weekRemaining(s, today, goals)!;
    // 2000 × 7 − 3500 × 5 < 0 → 0
    expect(r.left).toBe(0);
    expect(r.days).toBe(2);
    expect(r.warn).toBe(true);
  });
  it("sin días cerrados no hay cálculo", () => {
    const today = "2026-11-23";
    const w = periodRange("week", 0, today);
    const s = periodSummary({ from: w.from, to: w.to, today, data: {}, goals });
    expect(weekRemaining(s, today, goals)).toBeNull();
  });
  it("domingo completo: ya no quedan días", () => {
    const today = "2026-11-29";
    const w = periodRange("week", 0, today);
    const data = Object.fromEntries(daysBetween("2026-11-23", "2026-11-30").map((k) => [k, goodDay()]));
    const s = periodSummary({ from: w.from, to: w.to, today, data, goals });
    expect(weekRemaining(s, today, goals)).toBeNull();
  });
});

describe("alimentos", () => {
  it("valores para una cantidad", () => {
    expect(macrosForGrams({ kcal: 165, protein: 31, carbs: 0, fat: 3.6 }, 150)).toEqual({
      kcal: 248,
      protein: 46.5,
      carbs: 0,
      fat: 5.4,
    });
  });
  it("valores de la etiqueta para una ración pasan a 100 g", () => {
    expect(per100FromBase({ kcal: 250, protein: 10, carbs: 30, fat: 5 }, 250)).toEqual({
      kcal: 100,
      protein: 4,
      carbs: 12,
      fat: 2,
    });
    expect(per100FromBase({ kcal: 120, protein: 1, carbs: 2, fat: 3 }, 0).kcal).toBe(120);
  });
  it("registro sin gramos no tiene valores por 100 g", () => {
    expect(per100FromEntry({ kcal: 500, protein: 1, carbs: 1, fat: 1, grams: 0 })).toBeNull();
    expect(per100FromEntry({ kcal: 300, protein: 30, carbs: 0, fat: 6, grams: 200 })?.kcal).toBe(150);
  });
  it("búsqueda sin tildes", () => {
    expect(normalizeName("  Plátano ")).toBe("platano");
  });
});

describe("filtro de alimentos por categoría", () => {
  const foods = [
    { name: "Judías verdes cocidas", category: "vegetables" as const },
    { name: "Garbanzos (crudos)", category: "carbs_legumes" as const },
    { name: "Garbanzos cocidos", category: "carbs_legumes" as const },
    { name: "Pechuga de pollo", category: "protein" as const },
  ];
  it("combina texto sin tildes y categoría", () => {
    expect(filterFoods(foods, "judias", null).map((f) => f.name)).toEqual(["Judías verdes cocidas"]);
    expect(filterFoods(foods, "", "carbs_legumes")).toHaveLength(2);
    expect(filterFoods(foods, "crudos", "carbs_legumes").map((f) => f.name)).toEqual(["Garbanzos (crudos)"]);
    expect(filterFoods(foods, "pollo", "vegetables")).toEqual([]);
  });
  it("valida las categorías", () => {
    expect(isFoodCategory("fats")).toBe(true);
    expect(isFoodCategory("snacks")).toBe(false);
  });
});

describe("tipo de objetivo: déficit, mantenimiento y superávit", () => {
  const deficit: Goals = { ...goals, goalType: "deficit" };
  const surplus: Goals = { ...goals, goalType: "surplus" };
  const maintenance: Goals = { ...goals, goalType: "maintenance" };
  const tg = mealTarget("lunch", goals); // 800 kcal, mín. 42 g
  /** Día con kcal repartidas 20/40/40 y proteína suficiente. */
  const dayOf = (kcal: number): DayData => ({
    entries: [e("breakfast", kcal * 0.2, 30), e("lunch", kcal * 0.4, 60), e("dinner", kcal * 0.4, 60)],
    marks: {},
  });

  it("sin tipo se evalúa como mantenimiento", () => {
    expect(evaluateDay(dayOf(1700), goals).status).toBe(evaluateDay(dayOf(1700), maintenance).status);
    expect(evaluateDay(dayOf(1500), goals).status).toBe("no");
    expect(evaluateDay(dayOf(2200), maintenance).status).toBe("ok");
  });

  it("déficit · toma: cumple hasta +5 % y comer menos hasta el 60 %", () => {
    expect(evaluateMeal([e("lunch", 840, 50)], tg, null, "deficit").status).toBe("ok"); // 105 %
    expect(evaluateMeal([e("lunch", 850, 50)], tg, null, "deficit")).toMatchObject({ status: "no", why: "Te pasaste 50 kcal" });
    expect(evaluateMeal([e("lunch", 480, 50)], tg, null, "deficit").status).toBe("ok"); // 60 %
    expect(evaluateMeal([e("lunch", 470, 50)], tg, null, "deficit")).toMatchObject({ status: "no", why: DEFICIT_TOO_LOW });
  });
  it("déficit · día: cumple hasta +5 % y hasta el 75 %; por debajo, motivo de recuperación", () => {
    expect(evaluateDay(dayOf(2100), deficit).status).toBe("ok");
    expect(evaluateDay(dayOf(2150), deficit)).toMatchObject({ status: "no", why: "+150 kcal sobre el objetivo diario" });
    expect(evaluateDay(dayOf(1500), deficit).status).toBe("ok"); // 75 %
    const low = evaluateDay(dayOf(1400), deficit);
    expect(low.status).toBe("no");
    expect(low.why).toContain(DEFICIT_TOO_LOW);
  });

  it("superávit · toma: cumple del 95 % al 120 %; quedarse corto no cumple", () => {
    expect(evaluateMeal([e("lunch", 760, 50)], tg, null, "surplus").status).toBe("ok"); // 95 %
    expect(evaluateMeal([e("lunch", 960, 50)], tg, null, "surplus").status).toBe("ok"); // 120 %
    expect(evaluateMeal([e("lunch", 970, 50)], tg, null, "surplus").status).toBe("no");
    expect(evaluateMeal([e("lunch", 750, 50)], tg, null, "surplus")).toMatchObject({
      status: "no",
      why: "Te quedaste corto: 750 de 800 kcal",
    });
  });
  it("superávit · día: cumple del 95 % al 120 %", () => {
    expect(evaluateDay(dayOf(1900), surplus).status).toBe("ok");
    expect(evaluateDay(dayOf(2400), surplus).status).toBe("ok");
    expect(evaluateDay(dayOf(1850), surplus)).toMatchObject({ status: "no", why: "150 kcal por debajo del objetivo diario" });
    expect(evaluateDay(dayOf(2500), surplus).status).toBe("no");
  });

  it("la proteína mínima sigue siendo obligatoria en todos los tipos", () => {
    for (const t of ["deficit", "maintenance", "surplus"] as const) {
      expect(evaluateMeal([e("lunch", 800, 10)], tg, null, t).why).toBe("Falta proteína: 10 g de 42 g mínimo");
      const d = evaluateDay(
        { entries: [e("breakfast", 400, 20), e("lunch", 800, 50), e("dinner", 800, 50)], marks: {} },
        { ...goals, goalType: t },
      );
      expect(d).toMatchObject({ status: "no", why: "Proteína del día: 120 de 150 g" });
    }
  });

  it("la compensación entre tomas del mismo día se mantiene", () => {
    // Superávit: desayuno corto (300 de 400) compensado por una cena alta dentro del 120 % del día.
    const d = evaluateDay(
      { entries: [e("breakfast", 300, 30), e("lunch", 800, 60), e("dinner", 1000, 60)], marks: {} },
      surplus,
    );
    expect(d.status).toBe("ok");
    expect(d.meals.breakfast.status).toBe("comp");
    expect(d.meals.dinner.status).toBe("comp");
    // Déficit: comida muy corta compensada en el día (1650 kcal ≥ 75 %).
    const df = evaluateDay(
      { entries: [e("breakfast", 400, 30), e("lunch", 400, 60), e("dinner", 850, 60)], marks: {} },
      deficit,
    );
    expect(df.status).toBe("ok");
    expect(df.meals.lunch.status).toBe("comp");
    expect(df.meals.lunch.why).toBe(`${DEFICIT_TOO_LOW}, compensado en el día`);
  });

  it("validación y textos de la regla", () => {
    expect(isGoalType("deficit")).toBe(true);
    expect(isGoalType("bulk")).toBe(false);
    expect(goalRuleText("deficit").day).toContain("75 %");
    expect(goalRuleText("surplus").meal).toContain("120 %");
    expect(goalRuleText("maintenance").day).toContain("80 %");
  });
});
