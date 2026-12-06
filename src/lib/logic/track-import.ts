/**
 * Importar recorridos desde archivos GPX o TCX (tanda 5). Funciones puras: se ejecutan en el
 * navegador (el archivo no sale del dispositivo hasta guardar) y se prueban con Vitest.
 *
 * - Lee los puntos con hora (y altitud si la hay) de cada tramo (`<trkseg>` en GPX, `<Lap>`/`<Track>` en TCX).
 * - Aplica los mismos filtros que la grabación propia (`applyFix`): desplazamientos < 4 m y
 *   velocidades > 25 m/s se descartan; cada tramo nuevo no suma la distancia del hueco.
 * - Duración = suma de la duración de cada tramo (los huecos entre tramos no cuentan, como las pausas).
 */
import { applyFix, isSportId, markGap, trackDistance, type Recording, type SportId, type TrackPoint } from "./activity";

export type RawPoint = { lat: number; lng: number; time: number; ele: number | null };

export type ParsedTrack = {
  format: "gpx" | "tcx";
  name: string | null;
  /** Deporte deducido del archivo (si lo indica), para proponerlo. */
  sport: SportId | null;
  segments: RawPoint[][];
};

export type ImportedTrack = {
  startedAt: string;
  durationSeconds: number;
  distanceM: number;
  elevationGainM: number | null;
  track: TrackPoint[];
  sport: SportId | null;
  name: string | null;
};

export type TrackImportError = "empty" | "format" | "no-time" | "too-short";

export const TRACK_IMPORT_ERROR: Record<TrackImportError, string> = {
  empty: "El archivo no tiene puntos de recorrido.",
  format: "No es un archivo GPX ni TCX válido.",
  "no-time": "El recorrido no tiene horas: Pulso no puede saber la fecha ni la duración.",
  "too-short": "El recorrido dura menos de 10 segundos.",
};

/** Máximo de puntos que se guardan (igual que una grabación). */
export const IMPORT_MAX_POINTS = 15000;
/** Umbral para el desnivel: se ignoran subidas y bajadas de menos de 3 m (ruido del GPS). */
export const ELEVATION_THRESHOLD_M = 3;

const tag = (name: string) => `(?:[\\w-]+:)?${name}`;

function textOf(xml: string, name: string): string | null {
  const m = new RegExp(`<${tag(name)}(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</${tag(name)}>`, "i").exec(xml);
  return m ? decodeXml(m[1]!) : null;
}

function attrOf(attrs: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(attrs);
  return m ? (m[2] ?? m[3] ?? null) : null;
}

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function num(v: string | null): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function time(v: string | null): number {
  if (!v) return NaN;
  return Date.parse(v);
}

/** Deporte a partir del texto del archivo («running», «Biking», «cycling»…). */
export function guessSport(raw: string | null | undefined): SportId | null {
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (/run|trail|jog|carrera|correr/.test(s)) return "run";
  if (/bik|cycl|ride|bici/.test(s)) return "bike";
  if (/walk|hik|camin|senderis/.test(s)) return "walk";
  if (/row|remo|kayak|canoe/.test(s)) return "row";
  if (/swim|nata/.test(s)) return "swim";
  if (/sail|vela/.test(s)) return "sail";
  if (/padel|pádel/.test(s)) return "padel";
  return isSportId(s) && s !== "other" ? s : null;
}

/** Lee un archivo GPX o TCX. null si no es ninguno de los dos. */
export function parseTrackFile(text: string): ParsedTrack | null {
  if (new RegExp(`<${tag("gpx")}[\\s>]`, "i").test(text)) return parseGpx(text);
  if (new RegExp(`<${tag("TrainingCenterDatabase")}[\\s>]`, "i").test(text)) return parseTcx(text);
  return null;
}

function parseGpx(text: string): ParsedTrack {
  const segments: RawPoint[][] = [];
  const trkRe = new RegExp(`<${tag("trk")}[\\s>][\\s\\S]*?</${tag("trk")}>`, "gi");
  const segRe = new RegExp(`<${tag("trkseg")}[^>]*>([\\s\\S]*?)</${tag("trkseg")}>`, "gi");
  const ptRe = new RegExp(`<${tag("(?:trkpt|rtept)")}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag("(?:trkpt|rtept)")}>)`, "gi");
  const readPoints = (body: string) => {
    const pts: RawPoint[] = [];
    for (const m of body.matchAll(ptRe)) {
      const lat = num(attrOf(m[1]!, "lat"));
      const lng = num(attrOf(m[1]!, "lon"));
      if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const inner = m[2] ?? "";
      pts.push({ lat, lng, time: time(textOf(inner, "time")), ele: num(textOf(inner, "ele")) });
    }
    return pts;
  };
  let type: string | null = null;
  let name: string | null = null;
  for (const trk of text.matchAll(trkRe)) {
    const body = trk[0];
    type ??= textOf(body.replace(segRe, ""), "type");
    name ??= textOf(body.replace(segRe, ""), "name");
    for (const seg of body.matchAll(segRe)) {
      const pts = readPoints(seg[1]!);
      if (pts.length) segments.push(pts);
    }
  }
  if (!segments.length) {
    // Rutas (<rte>) o puntos sueltos sin <trkseg>.
    const pts = readPoints(text);
    if (pts.length) segments.push(pts);
  }
  name ??= textOf(text.replace(new RegExp(`<${tag("trk")}[\\s\\S]*`, "i"), ""), "name");
  return { format: "gpx", name, sport: guessSport(type), segments };
}

function parseTcx(text: string): ParsedTrack {
  const segments: RawPoint[][] = [];
  const actRe = new RegExp(`<${tag("Activity")}\\b([^>]*)>`, "i");
  const trackRe = new RegExp(`<${tag("Track")}>([\\s\\S]*?)</${tag("Track")}>`, "gi");
  const tpRe = new RegExp(`<${tag("Trackpoint")}>([\\s\\S]*?)</${tag("Trackpoint")}>`, "gi");
  for (const tr of text.matchAll(trackRe)) {
    const pts: RawPoint[] = [];
    for (const m of tr[1]!.matchAll(tpRe)) {
      const b = m[1]!;
      const lat = num(textOf(b, "LatitudeDegrees"));
      const lng = num(textOf(b, "LongitudeDegrees"));
      if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      pts.push({ lat, lng, time: time(textOf(b, "Time")), ele: num(textOf(b, "AltitudeMeters")) });
    }
    if (pts.length) segments.push(pts);
  }
  const act = actRe.exec(text);
  return { format: "tcx", name: null, sport: guessSport(act ? attrOf(act[1]!, "Sport") : null), segments };
}

/** Desnivel positivo (m) con histéresis de `ELEVATION_THRESHOLD_M` para no sumar el ruido. */
export function elevationGain(segments: readonly RawPoint[][]): number | null {
  let gain = 0;
  let any = false;
  for (const seg of segments) {
    let ref: number | null = null;
    for (const p of seg) {
      if (p.ele == null) continue;
      any = true;
      if (ref == null) ref = p.ele;
      else if (p.ele - ref >= ELEVATION_THRESHOLD_M) {
        gain += p.ele - ref;
        ref = p.ele;
      } else if (ref - p.ele >= ELEVATION_THRESHOLD_M) ref = p.ele;
    }
  }
  return any ? Math.round(gain) : null;
}

/** Reduce el recorrido a `max` puntos como mucho, conservando el inicio de cada tramo y el final. */
export function thinTrack(points: TrackPoint[], max = IMPORT_MAX_POINTS): TrackPoint[] {
  if (points.length <= max) return points;
  const step = Math.ceil(points.length / max);
  const out = points.filter((p, i) => i % step === 0 || p[3] || i === points.length - 1);
  return out.length <= max ? out : out.slice(0, max - 1).concat([points[points.length - 1]!]);
}

/** Convierte un archivo leído en una actividad lista para revisar y guardar. */
export function buildImport(parsed: ParsedTrack): ImportedTrack | { error: TrackImportError } {
  const segs = parsed.segments.map((s) => s.filter((p) => Number.isFinite(p.time)).sort((a, b) => a.time - b.time)).filter((s) => s.length);
  const total = parsed.segments.reduce((a, s) => a + s.length, 0);
  if (!total) return { error: "empty" };
  if (!segs.length) return { error: "no-time" };

  let rec: Recording = { points: [], distance: 0, gapNext: false };
  let duration = 0;
  for (const seg of segs) {
    rec = markGap(rec);
    duration += (seg[seg.length - 1]!.time - seg[0]!.time) / 1000;
    // Los archivos no traen la precisión de cada lectura: se toman como buenas (0 m).
    for (const p of seg) rec = applyFix(rec, { lat: p.lat, lng: p.lng, accuracy: 0, timestamp: p.time }, false).recording;
  }
  const durationSeconds = Math.round(duration);
  if (durationSeconds < 10) return { error: "too-short" };
  const track = thinTrack(rec.points);
  return {
    startedAt: new Date(segs[0]![0]!.time).toISOString(),
    durationSeconds,
    distanceM: Math.round(trackDistance(track)),
    elevationGainM: elevationGain(segs),
    track,
    sport: parsed.sport,
    name: parsed.name,
  };
}

/** Lee el texto de un archivo y devuelve la actividad o un error en español. */
export function importTrackText(text: string): ImportedTrack | { error: TrackImportError } {
  const parsed = parseTrackFile(text);
  if (!parsed) return { error: "format" };
  return buildImport(parsed);
}

// ─────────────────────────────────────────────
// Duplicados
// ─────────────────────────────────────────────

/** Margen para «misma hora de inicio». */
export const DUP_START_MS = 60_000;

/** Duplicado: empieza a la misma hora (±1 min) y dura parecido (±10 % o ±1 min, lo que sea mayor). */
export function isDuplicateActivity(
  a: { startedAt: string; durationSeconds: number },
  b: { startedAt: string; durationSeconds: number },
): boolean {
  const ds = Math.abs(Date.parse(a.startedAt) - Date.parse(b.startedAt));
  if (!(ds <= DUP_START_MS)) return false;
  const tol = Math.max(60, 0.1 * Math.max(a.durationSeconds, b.durationSeconds));
  return Math.abs(a.durationSeconds - b.durationSeconds) <= tol;
}
