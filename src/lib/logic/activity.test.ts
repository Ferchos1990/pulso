import { describe, expect, it } from "vitest";
import {
  detectGap,
  markGap,
  GPS_GAP_MS,
  activityKcal,
  applyFix,
  elapsedSeconds,
  haversine,
  paceText,
  parseTrack,
  routePath,
  sportOf,
  trackBounds,
  trackDistance,
  trackSegments,
  workoutKcal,
  type Recording,
  type TrackPoint,
} from "./activity";

const EMPTY: Recording = { points: [], distance: 0, gapNext: false };
// ~11,1 m por cada 0,0001° de latitud
const fix = (lat: number, ts: number, accuracy = 5) => ({ lat, lng: 2.17, accuracy, timestamp: ts });

describe("deportes y kcal", () => {
  it("MET por deporte y desconocido → Otro", () => {
    expect(sportOf("run").met).toBe(9.8);
    expect(sportOf("xyz").id).toBe("other");
  });
  it("kcal = MET × peso × horas, 75 kg sin registro", () => {
    expect(activityKcal("run", 3600, 80)).toBe(Math.round(9.8 * 80));
    expect(activityKcal("walk", 1800, null)).toBe(Math.round(3.8 * 75 * 0.5));
    expect(workoutKcal(3600, 70)).toBe(350);
  });
});

describe("paceText", () => {
  it("correr en min/km", () => expect(paceText("run", 5000, 1500)).toEqual(["5:00", "min/km"]));
  it("remo en min/500 m", () => expect(paceText("row", 2000, 480)).toEqual(["2:00", "min/500 m"]));
  it("natación en min/100 m", () => expect(paceText("swim", 1000, 1200)).toEqual(["2:00", "min/100 m"]));
  it("bici en km/h", () => expect(paceText("bike", 30000, 3600)).toEqual(["30,0", "km/h"]));
  it("pádel sin ritmo", () => expect(paceText("padel", 0, 3600)).toEqual(["–", ""]));
  it("menos de 20 m: sin ritmo", () => {
    expect(paceText("run", 10, 60)).toEqual(["–", "min/km"]);
    expect(paceText("bike", 0, 60)).toEqual(["0,0", "km/h"]);
  });
});

describe("filtros del GPS (applyFix)", () => {
  it("descarta precisión peor de 40 m", () => {
    expect(applyFix(EMPTY, fix(41, 0, 41), false).accepted).toBe(false);
    expect(applyFix(EMPTY, fix(41, 0, 40), false).accepted).toBe(true);
  });
  it("en pausa no graba", () => {
    expect(applyFix(EMPTY, fix(41, 0), true)).toMatchObject({ accepted: false, reason: "paused" });
  });
  it("descarta desplazamientos de menos de 4 m", () => {
    const r1 = applyFix(EMPTY, fix(41, 0), false).recording;
    const r2 = applyFix(r1, fix(41.00002, 5000), false); // ~2,2 m
    expect(r2).toMatchObject({ accepted: false, reason: "step" });
  });
  it("descarta velocidades de más de 25 m/s", () => {
    const r1 = applyFix(EMPTY, fix(41, 0), false).recording;
    const r2 = applyFix(r1, fix(41.001, 1000), false); // ~111 m en 1 s
    expect(r2).toMatchObject({ accepted: false, reason: "speed" });
  });
  it("suma la distancia de los puntos válidos", () => {
    let r = applyFix(EMPTY, fix(41, 0), false).recording;
    r = applyFix(r, fix(41.0001, 5000), false).recording;
    r = applyFix(r, fix(41.0002, 10000), false).recording;
    expect(r.points).toHaveLength(3);
    expect(r.distance).toBeGreaterThan(22);
    expect(r.distance).toBeLessThan(23);
  });
  it("tras reanudar empieza un tramo y no suma el hueco", () => {
    let r = applyFix(EMPTY, fix(41, 0), false).recording;
    r = applyFix(r, fix(41.0001, 5000), false).recording;
    const before = r.distance;
    r = { ...r, gapNext: true };
    r = applyFix(r, fix(41.01, 600000), false).recording; // ~1 km lejos tras la pausa
    expect(r.distance).toBe(before);
    expect(r.points[2]).toHaveLength(4);
    expect(r.gapNext).toBe(false);
    r = applyFix(r, fix(41.0101, 605000), false).recording;
    expect(r.distance).toBeGreaterThan(before + 11);
    expect(trackDistance(r.points)).toBeCloseTo(r.distance, 6);
  });
  it("el primer punto nunca marca tramo aunque haya pausa", () => {
    const r = applyFix({ ...EMPTY, gapNext: true }, fix(41, 0), false).recording;
    expect(r.points[0]).toHaveLength(3);
  });
});

describe("utilidades del recorrido", () => {
  const pts: TrackPoint[] = [
    [41, 2, 0],
    [41.001, 2, 1000],
    [41.002, 2.001, 2000, 1],
    [41.003, 2.001, 3000],
  ];
  it("haversine ~111 m por milésima de grado de latitud", () => {
    expect(haversine([41, 2], [41.001, 2])).toBeCloseTo(111.2, 0);
  });
  it("tramos para el mapa en [lng, lat]", () => {
    expect(trackSegments(pts)).toEqual([
      [
        [2, 41],
        [2, 41.001],
      ],
      [
        [2.001, 41.002],
        [2.001, 41.003],
      ],
    ]);
  });
  it("límites", () => expect(trackBounds(pts)).toEqual([[2, 41], [2.001, 41.003]]));
  it("path SVG con salto de tramo (M)", () => {
    const p = routePath(pts, 100, 100, 10)!;
    expect(p.d.match(/M/g)).toHaveLength(2);
    expect(routePath(pts.slice(0, 1), 100, 100)).toBeNull();
  });
  it("parseTrack descarta basura", () => {
    expect(parseTrack([[41, 2, 0], ["x", 2, 0], [100, 2, 0], [41, 2, 5, 1]])).toEqual([
      [41, 2, 0],
      [41, 2, 5, 1],
    ]);
    expect(parseTrack(null)).toEqual([]);
  });
  it("tiempo en movimiento con pausa", () => {
    expect(elapsedSeconds(60000, 1000, false, 31000)).toBe(90);
    expect(elapsedSeconds(60000, 1000, true, 31000)).toBe(60);
  });
});

describe("huecos por bloqueo (detectGap, markGap)", () => {
  it("detecta un hueco solo si pasan más de 20 s sin la página viva y no está en pausa", () => {
    expect(detectGap(0, GPS_GAP_MS, false)).toBe(0);
    expect(detectGap(0, 90_000, false)).toBe(90_000);
    expect(detectGap(0, 90_000, true)).toBe(0);
  });

  it("no suma la distancia del hueco y empieza un tramo nuevo", () => {
    let rec: Recording = { points: [], distance: 0, gapNext: false };
    rec = applyFix(rec, fix(41.38, 0), false).recording;
    rec = applyFix(rec, fix(41.3801, 5000), false).recording;
    const before = rec.distance;
    expect(before).toBeGreaterThan(10);
    rec = markGap(rec);
    // Tras el bloqueo aparece ~1,1 km más al norte: no se suma.
    rec = applyFix(rec, fix(41.3901, 300_000), false).recording;
    expect(rec.distance).toBe(before);
    expect(rec.points.at(-1)?.[3]).toBe(1);
    expect(trackDistance(rec.points)).toBeCloseTo(before, 6);
    // Después sigue sumando con normalidad.
    rec = applyFix(rec, fix(41.3902, 305_000), false).recording;
    expect(rec.distance).toBeGreaterThan(before + 10);
  });

  it("sin puntos no marca nada", () => {
    const rec: Recording = { points: [], distance: 0, gapNext: false };
    expect(markGap(rec)).toBe(rec);
  });
});
