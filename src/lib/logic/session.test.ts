import { describe, expect, it } from "vitest";
import { addSet, buildDraft, draftToPayload, isWorkoutDraft, toggleSet, type WorkoutDraft } from "./session";

const ITEM = { exerciseId: "ex-1", name: "Press banca", sets: 3, reps: "8-12", restSeconds: 90, superset: null };

/** Acceso con índice que falla el test si no existe (noUncheckedIndexedAccess). */
function at<T>(list: T[], i: number): T {
  const v = list[i];
  if (v === undefined) throw new Error(`Sin elemento ${i}`);
  return v;
}

function draft(): WorkoutDraft {
  return buildDraft({
    name: "Fullbody A",
    routineId: "r-1",
    items: [ITEM, { ...ITEM, exerciseId: "ex-2", name: "Remo", sets: 2 }],
    lastSets: { "ex-1": [{ kg: 80, reps: 10, rpe: 8 }, { kg: 80, reps: 9, rpe: 8.5 }] },
    now: Date.parse("2026-11-28T17:00:00Z"),
  });
}

describe("buildDraft", () => {
  it("crea las series con la referencia Anterior y la sugerencia", () => {
    const d = draft();
    const first = at(d.exercises, 0);
    expect(first.sets).toHaveLength(3);
    expect(at(first.sets, 0).prev).toEqual({ kg: 80, reps: 10, rpe: 8 });
    expect(at(first.sets, 2).prev).toBeNull();
    expect(first.tip).toBe("Repite 80 kg hasta consolidarla.");
    expect(at(d.exercises, 1).tip).toBeNull();
  });
});

describe("toggleSet", () => {
  it("al marcar rellena kg y reps vacíos con la serie anterior", () => {
    const ex = toggleSet(at(draft().exercises, 0), 0);
    expect(ex.sets[0]).toMatchObject({ done: true, kg: "80", reps: "10" });
  });
  it("sin anterior usa el mínimo del rango", () => {
    const ex = toggleSet(at(draft().exercises, 0), 2);
    expect(ex.sets[2]).toMatchObject({ done: true, kg: "", reps: "8" });
  });
  it("desmarcar conserva lo escrito", () => {
    const once = toggleSet(at(draft().exercises, 0), 0);
    const twice = toggleSet(once, 0);
    expect(twice.sets[0]).toMatchObject({ done: false, kg: "80", reps: "10" });
  });
});

describe("addSet", () => {
  it("la nueva serie toma como referencia la última", () => {
    const ex = at(draft().exercises, 0);
    ex.sets[2] = { ...at(ex.sets, 2), kg: "85", reps: "8" };
    const next = addSet(ex);
    expect(next.sets).toHaveLength(4);
    expect(at(next.sets, 3).prev).toEqual({ kg: 85, reps: 8, rpe: null });
  });
});

describe("draftToPayload", () => {
  const now = Date.parse("2026-11-28T18:00:00Z");

  it("sin series marcadas", () => {
    const r = draftToPayload(draft(), now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("empty");
  });

  it("solo guarda las series marcadas, con coma decimal y duración real", () => {
    const d = draft();
    d.exercises[0] = toggleSet(at(d.exercises, 0), 0);
    at(d.exercises, 0).sets[1] = { ...at(at(d.exercises, 0).sets, 1), kg: "82,5", reps: "8", rpe: "9", done: true };
    const r = draftToPayload(d, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.durationSeconds).toBe(3600);
    expect(r.payload.startedAt).toBe("2026-11-28T17:00:00.000Z");
    expect(r.payload.exercises).toHaveLength(1);
    expect(at(r.payload.exercises, 0).sets).toEqual([
      { kg: 80, reps: 10, rpe: null },
      { kg: 82.5, reps: 8, rpe: 9 },
    ]);
  });

  it("entreno pasado: fecha y hora de Madrid y duración manual", () => {
    const d = { ...draft(), past: { date: "2026-11-27", time: "19:15", minutes: "55" } };
    d.exercises[0] = toggleSet(at(d.exercises, 0), 0);
    const r = draftToPayload(d, now);
    expect(r.ok && r.payload.startedAt).toBe("2026-11-27T18:15:00.000Z");
    expect(r.ok && r.payload.durationSeconds).toBe(3300);
  });

  it("entreno pasado sin duración", () => {
    const d = { ...draft(), past: { date: "2026-11-27", time: "19:15", minutes: "" } };
    d.exercises[0] = toggleSet(at(d.exercises, 0), 0);
    const r = draftToPayload(d, now);
    expect(!r.ok && r.reason).toBe("duration");
  });

  it("entreno pasado con fecha futura", () => {
    const d = { ...draft(), past: { date: "2026-11-30", time: "10:00", minutes: "60" } };
    d.exercises[0] = toggleSet(at(d.exercises, 0), 0);
    expect(draftToPayload(d, now)).toMatchObject({ ok: false, reason: "future" });
  });

  it("RPE fuera de rango", () => {
    const d = draft();
    at(d.exercises, 0).sets[0] = { ...at(at(d.exercises, 0).sets, 0), kg: "80", reps: "8", rpe: "12", done: true };
    expect(draftToPayload(d, now)).toMatchObject({ ok: false, reason: "rpe" });
  });

  it("conserva editId al editar", () => {
    const d = { ...draft(), editId: "w-1", past: { date: "2026-11-27", time: "19:15", minutes: "60" } };
    d.exercises[0] = toggleSet(at(d.exercises, 0), 0);
    const r = draftToPayload(d, now);
    expect(r.ok && r.payload.editId).toBe("w-1");
  });
});

describe("isWorkoutDraft", () => {
  it("reconoce un borrador y rechaza basura", () => {
    expect(isWorkoutDraft(draft())).toBe(true);
    expect(isWorkoutDraft(null)).toBe(false);
    expect(isWorkoutDraft({ v: 2 })).toBe(false);
  });
});
