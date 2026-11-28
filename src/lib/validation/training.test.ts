import { describe, expect, it } from "vitest";
import { exerciseSchema, routineSchema, workoutSchema } from "./training";

const EX = "6f1c2b3a-1d2e-4f50-8a9b-0c1d2e3f4a5b";

describe("routineSchema", () => {
  it("normaliza textos vacíos a null", () => {
    const r = routineSchema.parse({
      name: "  Fullbody A ",
      items: [{ exerciseId: EX, sets: "3", reps: "8-12", restSeconds: 90, superset: "", note: " ", alternative: "Remo" }],
    });
    expect(r.name).toBe("Fullbody A");
    expect(r.items[0]).toMatchObject({ sets: 3, superset: null, note: null, alternative: "Remo" });
  });
  it("exige nombre", () => {
    const r = routineSchema.safeParse({ name: " ", items: [] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("Ponle nombre a la rutina.");
  });
  it("limita las series a 1–20", () => {
    expect(routineSchema.safeParse({ name: "A", items: [{ exerciseId: EX, sets: 0, reps: "", restSeconds: 0 }] }).success).toBe(false);
    expect(routineSchema.safeParse({ name: "A", items: [{ exerciseId: EX, sets: 21, reps: "", restSeconds: 0 }] }).success).toBe(false);
  });
});

describe("exerciseSchema", () => {
  it("valida grupo muscular", () => {
    expect(exerciseSchema.safeParse({ name: "Remo Gironda", muscleGroup: "back" }).success).toBe(true);
    expect(exerciseSchema.safeParse({ name: "Remo", muscleGroup: "espalda" }).success).toBe(false);
  });
});

describe("workoutSchema", () => {
  const base = {
    routineId: null,
    name: "Entreno libre",
    startedAt: "2026-11-28T17:30:00.000Z",
    durationSeconds: 3600,
    exercises: [{ exerciseId: EX, name: "Press banca", sets: [{ kg: 80, reps: 8, rpe: 8 }] }],
  };
  it("acepta un entreno válido", () => {
    expect(workoutSchema.safeParse(base).success).toBe(true);
  });
  it("rechaza un entreno sin series", () => {
    expect(workoutSchema.safeParse({ ...base, exercises: [] }).success).toBe(false);
  });
  it("rechaza RPE fuera de 1–10", () => {
    const bad = { ...base, exercises: [{ ...base.exercises[0], sets: [{ kg: 80, reps: 8, rpe: 11 }] }] };
    expect(workoutSchema.safeParse(bad).success).toBe(false);
  });
});
