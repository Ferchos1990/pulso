import { describe, expect, it } from "vitest";
import {
  afterSetAction,
  afterSetMessage,
  estimatedOneRepMax,
  fillSetOnCheck,
  formatDuration,
  formatSet,
  lastSetsByExercise,
  parseDecimal,
  parseRepRange,
  REST_OPTIONS,
  restLabel,
  restOptionsFor,
  sessionBest,
  strengthSeries,
  suggestProgression,
  volume,
} from "./training";

describe("parseDecimal", () => {
  it("acepta coma y punto decimal", () => {
    expect(parseDecimal("82,5")).toBe(82.5);
    expect(parseDecimal("82.5")).toBe(82.5);
  });
  it("vacío o inválido es 0", () => {
    expect(parseDecimal("")).toBe(0);
    expect(parseDecimal("abc")).toBe(0);
    expect(parseDecimal(undefined)).toBe(0);
  });
});

describe("formatDuration", () => {
  it("minutos y segundos", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(90)).toBe("1:30");
  });
  it("con horas", () => {
    expect(formatDuration(3725)).toBe("1:02:05");
  });
  it("nunca negativa", () => {
    expect(formatDuration(-5)).toBe("0:00");
  });
});

describe("formatSet", () => {
  it("kg × reps @RPE con coma decimal", () => {
    expect(formatSet({ kg: 82.5, reps: 8, rpe: 8.5 })).toBe("82,5×8 @8,5");
    expect(formatSet({ kg: 80, reps: 10 })).toBe("80×10");
  });
});

describe("descansos", () => {
  it("las opciones son las de docs/05", () => {
    expect([...REST_OPTIONS]).toEqual([0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300]);
  });
  it("etiquetas", () => {
    expect(restLabel(0)).toBe("Sin descanso");
    expect(restLabel(45)).toBe("45 s");
    expect(restLabel(90)).toBe("1:30 min");
    expect(restLabel(120)).toBe("2:00 min");
  });
  it("añade el valor actual si no es estándar, ordenado", () => {
    expect(restOptionsFor(90)).toEqual([...REST_OPTIONS]);
    expect(restOptionsFor(100)).toEqual([0, 30, 45, 60, 75, 90, 100, 120, 150, 180, 240, 300]);
  });
});

describe("afterSetAction", () => {
  const exs = [
    { name: "Press banca", restSeconds: 0, superset: "1" },
    { name: "Remo con barra", restSeconds: 90, superset: "1" },
    { name: "Plancha", restSeconds: 0, superset: null },
    { name: "Curl", restSeconds: 0, superset: "2" },
    { name: "Fondos", restSeconds: 0, superset: "3" },
  ];
  it("arranca el descanso del ejercicio", () => {
    expect(afterSetAction(exs, 1)).toEqual({ kind: "rest", seconds: 90 });
  });
  it("superserie sin descanso: pasa al siguiente", () => {
    const a = afterSetAction(exs, 0);
    expect(a).toEqual({ kind: "superset", next: "Remo con barra" });
    expect(afterSetMessage(a)).toBe("Superserie: sin descanso, pasa a Remo con barra");
  });
  it("sin descanso y sin superserie", () => {
    expect(afterSetAction(exs, 2)).toEqual({ kind: "no-rest" });
    expect(afterSetMessage({ kind: "no-rest" })).toBe("Este ejercicio está sin descanso");
  });
  it("superserie distinta al siguiente no cuenta", () => {
    expect(afterSetAction(exs, 3)).toEqual({ kind: "no-rest" });
  });
  it("último ejercicio sin descanso", () => {
    expect(afterSetAction(exs, 4)).toEqual({ kind: "no-rest" });
  });
  it("el descanso no muestra mensaje", () => {
    expect(afterSetMessage({ kind: "rest", seconds: 60 })).toBeNull();
  });
});

describe("parseRepRange", () => {
  it("rango", () => {
    expect(parseRepRange("8-12")).toEqual({ lo: 8, hi: 12 });
    expect(parseRepRange("6 - 8")).toEqual({ lo: 6, hi: 8 });
  });
  it("texto libre o vacío", () => {
    expect(parseRepRange("1 ronda")).toBeNull();
    expect(parseRepRange("10")).toBeNull();
    expect(parseRepRange("")).toBeNull();
    expect(parseRepRange(null)).toBeNull();
  });
});

describe("fillSetOnCheck", () => {
  it("rellena con la serie anterior si están vacíos", () => {
    expect(fillSetOnCheck({ kg: "", reps: "" }, { kg: 80, reps: 9 }, "8-12")).toEqual({ kg: "80", reps: "9" });
  });
  it("sin anterior usa el mínimo del rango para las reps", () => {
    expect(fillSetOnCheck({ kg: "", reps: "" }, undefined, "8-12")).toEqual({ kg: "", reps: "8" });
  });
  it("no toca lo que ya está escrito", () => {
    expect(fillSetOnCheck({ kg: "85", reps: "7" }, { kg: 80, reps: 9 }, "8-12")).toEqual({ kg: "85", reps: "7" });
  });
  it("peso corporal anterior (0 kg) se respeta", () => {
    expect(fillSetOnCheck({ kg: "", reps: "" }, { kg: 0, reps: 12 }, "")).toEqual({ kg: "0", reps: "12" });
  });
  it("sin anterior ni objetivo deja reps vacías", () => {
    expect(fillSetOnCheck({ kg: "", reps: "" }, undefined, "")).toEqual({ kg: "", reps: "" });
  });
});

describe("métricas", () => {
  const sets = [
    { kg: 80, reps: 10 },
    { kg: 85, reps: 8 },
    { kg: 0, reps: 15 },
  ];
  it("volumen = Σ kg × reps", () => {
    expect(volume(sets)).toBe(800 + 680);
    expect(volume([])).toBe(0);
  });
  it("1RM de Epley", () => {
    expect(estimatedOneRepMax(100, 0)).toBe(100);
    expect(estimatedOneRepMax(90, 6)).toBeCloseTo(108);
  });
  it("mejor marca de la sesión", () => {
    const b = sessionBest(sets);
    expect(b.e1rm).toBeCloseTo(85 * (1 + 8 / 30));
    expect(b.kg).toBe(85);
    expect(b.reps).toBe(15);
  });
  it("serie de fuerza con peso: 1RM redondeado a un decimal", () => {
    const s = strengthSeries([[{ kg: 100, reps: 5 }], [{ kg: 102.5, reps: 5 }]]);
    expect(s.bodyweight).toBe(false);
    expect(s.values).toEqual([116.7, 119.6]);
    expect(s.topKg).toEqual([100, 102.5]);
  });
  it("serie de fuerza con peso corporal: reps máximas", () => {
    const s = strengthSeries([
      [{ kg: 0, reps: 8 }, { kg: 0, reps: 10 }],
      [{ kg: 0, reps: 12 }],
    ]);
    expect(s.bodyweight).toBe(true);
    expect(s.values).toEqual([10, 12]);
    expect(s.topKg).toEqual([null, null]);
  });
});

describe("suggestProgression (orden de reglas de docs/05)", () => {
  const T = "8-12";
  it("sin series previas o sin rango: nada", () => {
    expect(suggestProgression([], T)).toBeNull();
    expect(suggestProgression([{ kg: 80, reps: 10, rpe: 8 }], "1 ronda")).toBeNull();
  });
  it("1. sin RPE: pide anotarlo", () => {
    const s = suggestProgression([{ kg: 80, reps: 10 }, { kg: 82.5, reps: 9 }], T);
    expect(s?.kind).toBe("no-rpe");
    expect(s?.message).toBe("Última vez: 82,5 kg. Anota el RPE para recibir la sugerencia de progresión.");
  });
  it("1. sin RPE y peso corporal", () => {
    expect(suggestProgression([{ kg: 0, reps: 10 }], T)?.message).toContain("la misma carga");
  });
  it("2. RPE medio ≥ 9,5 y alguna serie por debajo del mínimo: baja", () => {
    const s = suggestProgression([{ kg: 80, reps: 8, rpe: 9.5 }, { kg: 80, reps: 7, rpe: 10 }], T);
    expect(s?.kind).toBe("lower");
  });
  it("3. RPE medio > 8: repite", () => {
    const s = suggestProgression([{ kg: 80, reps: 10, rpe: 9 }, { kg: 80, reps: 9, rpe: 8.5 }], T);
    expect(s).toEqual({ kind: "repeat", message: "Repite 80 kg hasta consolidarla." });
  });
  it("3. RPE ≥ 9,5 sin fallos: repite (no baja)", () => {
    expect(suggestProgression([{ kg: 80, reps: 10, rpe: 10 }], T)?.kind).toBe("repeat");
  });
  it("3. más de una serie por debajo del mínimo aunque el RPE sea bajo: repite", () => {
    const s = suggestProgression(
      [{ kg: 80, reps: 7, rpe: 6 }, { kg: 80, reps: 6, rpe: 6 }, { kg: 80, reps: 10, rpe: 6 }],
      T,
    );
    expect(s?.kind).toBe("repeat");
  });
  it("4. RPE medio < 7: sube", () => {
    const s = suggestProgression([{ kg: 80, reps: 10, rpe: 6 }, { kg: 80, reps: 10, rpe: 6.5 }], T);
    expect(s).toEqual({ kind: "increase", message: "Sube la carga: la última vez te sobró (RPE medio 6,3)." });
  });
  it("5. todas las series en el tope del rango: sube peso", () => {
    const s = suggestProgression([{ kg: 80, reps: 12, rpe: 8 }, { kg: 80, reps: 13, rpe: 7.5 }], T);
    expect(s?.kind).toBe("top");
  });
  it("6. en otro caso: mantén y suma repeticiones", () => {
    const s = suggestProgression([{ kg: 80, reps: 10, rpe: 8 }, { kg: 80, reps: 9, rpe: 7 }], T);
    expect(s).toEqual({ kind: "add-reps", message: "Mantén 80 kg y suma repeticiones hasta llegar a 12." });
  });
  it("RPE 8 justo no cuenta como > 8", () => {
    expect(suggestProgression([{ kg: 80, reps: 10, rpe: 8 }], T)?.kind).toBe("add-reps");
  });
  it("RPE 7 justo no cuenta como < 7", () => {
    expect(suggestProgression([{ kg: 80, reps: 10, rpe: 7 }], T)?.kind).toBe("add-reps");
  });
  it("las series sin RPE no cuentan para la media", () => {
    const s = suggestProgression([{ kg: 80, reps: 10, rpe: 6 }, { kg: 80, reps: 10 }], T);
    expect(s?.kind).toBe("increase");
  });
});

describe("lastSetsByExercise", () => {
  it("toma las series de la sesión más reciente de cada ejercicio", () => {
    const workouts = [
      { sets: [{ exerciseId: "a", kg: 90, reps: 5 }] },
      {
        sets: [
          { exerciseId: "a", kg: 80, reps: 8 },
          { exerciseId: "b", kg: 20, reps: 12 },
          { exerciseId: "b", kg: 22, reps: 10 },
          { exerciseId: null, kg: 10, reps: 10 },
        ],
      },
    ];
    const m = lastSetsByExercise(workouts);
    expect(m.get("a")).toEqual([{ exerciseId: "a", kg: 90, reps: 5 }]);
    expect(m.get("b")?.map((s) => s.kg)).toEqual([20, 22]);
    expect(m.size).toBe(2);
  });
});
