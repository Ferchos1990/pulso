/**
 * Lógica de actividades portada de legacy/pulso-v1.html (ver docs/05, sección Actividades).
 * Funciones puras: reciben datos y devuelven resultados, sin base de datos ni navegador.
 */
import { formatDuration, formatFixed } from "./training";

// ─────────────────────────────────────────────
// Deportes
// ─────────────────────────────────────────────

export const SPORT_IDS = ["run", "row", "bike", "walk", "sail", "padel", "swim", "other"] as const;
export type SportId = (typeof SPORT_IDS)[number];

/** Cómo se expresa el ritmo: min/km, min/500 m, min/100 m, km/h o sin ritmo. */
export type PaceKind = "km" | "500" | "100" | "kmh" | "none";

export type Sport = { id: SportId; name: string; met: number; pace: PaceKind };

/** Deportes de docs/05 con su MET y su forma de ritmo (mismo orden que en v1). */
export const SPORTS: readonly Sport[] = [
  { id: "run", name: "Correr", met: 9.8, pace: "km" },
  { id: "row", name: "Remo", met: 7, pace: "500" },
  { id: "bike", name: "Bici", met: 7.5, pace: "kmh" },
  { id: "walk", name: "Caminar", met: 3.8, pace: "km" },
  { id: "sail", name: "Vela", met: 3, pace: "kmh" },
  { id: "padel", name: "Pádel", met: 6, pace: "none" },
  { id: "swim", name: "Natación", met: 7, pace: "100" },
  { id: "other", name: "Otro", met: 5, pace: "kmh" },
];

/** Deporte por id; si no se reconoce, «Otro». */
export function sportOf(id: string): Sport {
  return SPORTS.find((s) => s.id === id) ?? SPORTS[SPORTS.length - 1]!;
}

export function isSportId(value: unknown): value is SportId {
  return typeof value === "string" && (SPORT_IDS as readonly string[]).includes(value);
}

// ─────────────────────────────────────────────
// Calorías estimadas
// ─────────────────────────────────────────────

/** MET del gimnasio. */
export const GYM_MET = 5;
/** Peso que se usa si no hay ningún registro de peso. */
export const DEFAULT_WEIGHT_KG = 75;

/** Kcal estimadas = MET × peso (último registro o 75 kg) × horas. */
export function estimatedKcal(met: number, durationSeconds: number, weightKg: number | null | undefined): number {
  const kg = weightKg && weightKg > 0 ? weightKg : DEFAULT_WEIGHT_KG;
  return Math.round(met * kg * (Math.max(0, durationSeconds) / 3600));
}

export function activityKcal(sport: string, durationSeconds: number, weightKg?: number | null): number {
  return estimatedKcal(sportOf(sport).met, durationSeconds, weightKg);
}

export function workoutKcal(durationSeconds: number, weightKg?: number | null): number {
  return estimatedKcal(GYM_MET, durationSeconds, weightKg);
}

// ─────────────────────────────────────────────
// Ritmo
// ─────────────────────────────────────────────

const PACE_UNIT: Record<PaceKind, string> = {
  km: "min/km",
  "500": "min/500 m",
  "100": "min/100 m",
  kmh: "km/h",
  none: "",
};

/** Ritmo como [valor, unidad] (como `paceText` en v1). Con menos de 20 m no hay ritmo. */
export function paceText(sport: string, distanceM: number, seconds: number): [string, string] {
  const p = sportOf(sport).pace;
  if (!distanceM || distanceM < 20 || !seconds) return p === "kmh" ? ["0,0", "km/h"] : ["–", PACE_UNIT[p]];
  if (p === "km") return [formatDuration(seconds / (distanceM / 1000)), PACE_UNIT.km];
  if (p === "500") return [formatDuration(seconds / (distanceM / 500)), PACE_UNIT["500"]];
  if (p === "100") return [formatDuration(seconds / (distanceM / 100)), PACE_UNIT["100"]];
  if (p === "kmh") return [formatFixed(distanceM / 1000 / (seconds / 3600), 1), PACE_UNIT.kmh];
  return ["–", ""];
}

/** Kilómetros con dos decimales ("5,24"). */
export function formatKm(distanceM: number): string {
  return formatFixed(distanceM / 1000, 2);
}

// ─────────────────────────────────────────────
// GPS
// ─────────────────────────────────────────────

/**
 * Punto del recorrido: [lat, lng, ms] o [lat, lng, ms, 1] si empieza un tramo nuevo
 * (tras una pausa). Es el formato de `activities.track`.
 */
export type TrackPoint = [number, number, number] | [number, number, number, 1];

/** Filtros de docs/05. */
export const GPS_MAX_ACCURACY_M = 40;
export const GPS_MIN_STEP_M = 4;
export const GPS_MAX_SPEED_MS = 25;

/** Distancia en metros entre dos puntos (fórmula del haversine). */
export function haversine(a: readonly [number, number, ...unknown[]], b: readonly [number, number, ...unknown[]]): number {
  const R = 6371000;
  const r = Math.PI / 180;
  const dLa = (b[0] - a[0]) * r;
  const dLo = (b[1] - a[1]) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, x)));
}

export type Recording = {
  points: TrackPoint[];
  /** Metros acumulados (sin contar los huecos entre tramos). */
  distance: number;
  /** true tras reanudar: el siguiente punto empieza tramo y no suma distancia. */
  gapNext: boolean;
};

export type GpsFix = { lat: number; lng: number; accuracy: number; timestamp: number };

export type FixResult = { recording: Recording; accepted: boolean; reason?: "paused" | "accuracy" | "step" | "speed" };

/**
 * Aplica una lectura del GPS a la grabación (onPos de v1): descarta lecturas con precisión
 * peor de 40 m, desplazamientos de menos de 4 m y velocidades de más de 25 m/s. Tras una pausa
 * el punto empieza un tramo nuevo y no se suma la distancia del hueco.
 */
export function applyFix(rec: Recording, fix: GpsFix, paused: boolean): FixResult {
  if (paused) return { recording: rec, accepted: false, reason: "paused" };
  if (!(fix.accuracy <= GPS_MAX_ACCURACY_M)) return { recording: rec, accepted: false, reason: "accuracy" };
  const pt: [number, number, number] = [round6(fix.lat), round6(fix.lng), Math.round(fix.timestamp)];
  const last = rec.points[rec.points.length - 1];
  let distance = rec.distance;
  if (last && !rec.gapNext) {
    const d = haversine(last, pt);
    const dt = (pt[2] - last[2]) / 1000;
    if (d < GPS_MIN_STEP_M) return { recording: rec, accepted: false, reason: "step" };
    if (dt > 0 && d / dt > GPS_MAX_SPEED_MS) return { recording: rec, accepted: false, reason: "speed" };
    distance += d;
  }
  const point: TrackPoint = rec.gapNext && rec.points.length ? [...pt, 1] : pt;
  return { recording: { points: [...rec.points, point], distance, gapNext: false }, accepted: true };
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** Distancia de un recorrido respetando los tramos (no suma los huecos de las pausas). */
export function trackDistance(points: readonly TrackPoint[]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i]![3]) continue;
    d += haversine(points[i - 1]!, points[i]!);
  }
  return d;
}

/**
 * Huecos por bloqueo: si el iPhone se bloquea o Pulso pasa a segundo plano, el navegador deja de
 * dar lecturas del GPS (y de ejecutar la página). Si al volver han pasado más de 20 s sin que la
 * página estuviera viva, hay un hueco en el recorrido.
 */
export const GPS_GAP_MS = 20_000;

/**
 * Milisegundos del hueco si, grabando sin pausa, la página no ha estado viva desde `lastAliveMs`
 * durante más de `GPS_GAP_MS`; si no, 0. En pausa no hay hueco: al reanudar ya empieza tramo nuevo.
 */
export function detectGap(lastAliveMs: number, nowMs: number, paused: boolean): number {
  if (paused) return 0;
  const gap = nowMs - lastAliveMs;
  return gap > GPS_GAP_MS ? gap : 0;
}

/**
 * Marca un hueco en la grabación: el siguiente punto empieza tramo nuevo y la distancia entre el
 * último punto antes del hueco y el primero después **no se suma** (como tras una pausa).
 */
export function markGap(rec: Recording): Recording {
  return rec.points.length ? { ...rec, gapNext: true } : rec;
}

/** Tiempo en movimiento (s): acumulado + lo que lleva desde la última reanudación. */
export function elapsedSeconds(accMs: number, sinceMs: number, paused: boolean, nowMs: number): number {
  return (accMs + (paused ? 0 : Math.max(0, nowMs - sinceMs))) / 1000;
}

// ─────────────────────────────────────────────
// Dibujo del recorrido (miniatura sin mapa)
// ─────────────────────────────────────────────

export type RoutePath = { d: string; start: [number, number]; end: [number, number] };

/**
 * Proyección equirectangular con corrección por el coseno de la latitud (routeSvg de v1).
 * Devuelve el `d` de un <path> en un lienzo de `w`×`h`, o null si hay menos de 2 puntos.
 */
export function routePath(points: readonly TrackPoint[] | null | undefined, w: number, h: number, pad = 16): RoutePath | null {
  if (!points || points.length < 2) return null;
  let minLa = Infinity, maxLa = -Infinity, minLo = Infinity, maxLo = -Infinity;
  for (const p of points) {
    minLa = Math.min(minLa, p[0]);
    maxLa = Math.max(maxLa, p[0]);
    minLo = Math.min(minLo, p[1]);
    maxLo = Math.max(maxLo, p[1]);
  }
  const k = Math.cos((((minLa + maxLa) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLo - minLo) * k, 1e-5);
  const spanY = Math.max(maxLa - minLa, 1e-5);
  const sc = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const ox = (w - spanX * sc) / 2;
  const oy = (h - spanY * sc) / 2;
  const X = (p: TrackPoint) => Math.round((ox + (p[1] - minLo) * k * sc) * 10) / 10;
  const Y = (p: TrackPoint) => Math.round((oy + (maxLa - p[0]) * sc) * 10) / 10;
  let d = "";
  points.forEach((p, i) => {
    d += `${i === 0 || p[3] ? "M" : "L"}${X(p)} ${Y(p)}`;
  });
  const s = points[0]!;
  const e = points[points.length - 1]!;
  return { d, start: [X(s), Y(s)], end: [X(e), Y(e)] };
}

/** Tramos del recorrido como listas de [lng, lat] (para dibujarlos en el mapa). */
export function trackSegments(points: readonly TrackPoint[] | null | undefined): [number, number][][] {
  const out: [number, number][][] = [];
  for (const p of points ?? []) {
    if (!out.length || p[3]) out.push([]);
    out[out.length - 1]!.push([p[1], p[0]]);
  }
  return out;
}

/** Límites del recorrido [[minLng, minLat], [maxLng, maxLat]] o null. */
export function trackBounds(points: readonly TrackPoint[] | null | undefined): [[number, number], [number, number]] | null {
  if (!points?.length) return null;
  let minLa = Infinity, maxLa = -Infinity, minLo = Infinity, maxLo = -Infinity;
  for (const p of points) {
    minLa = Math.min(minLa, p[0]);
    maxLa = Math.max(maxLa, p[0]);
    minLo = Math.min(minLo, p[1]);
    maxLo = Math.max(maxLo, p[1]);
  }
  return [
    [minLo, minLa],
    [maxLo, maxLa],
  ];
}

/** Valida y normaliza un recorrido guardado (jsonb) a TrackPoint[]; descarta lo que no encaje. */
export function parseTrack(value: unknown): TrackPoint[] {
  if (!Array.isArray(value)) return [];
  const out: TrackPoint[] = [];
  for (const p of value) {
    if (!Array.isArray(p) || p.length < 3) continue;
    const [la, lo, ts, seg] = p as unknown[];
    if (typeof la !== "number" || typeof lo !== "number" || typeof ts !== "number") continue;
    if (Math.abs(la) > 90 || Math.abs(lo) > 180) continue;
    out.push(seg ? [la, lo, ts, 1] : [la, lo, ts]);
  }
  return out;
}
