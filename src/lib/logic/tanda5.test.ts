import { describe, expect, it } from "vitest";
import type { BodyEntry } from "./body";
import {
  changesSince,
  entriesSince,
  lastProDate,
  monthsBefore,
  parseSinceChoice,
  periodsSince,
  serializeSinceChoice,
  sinceDate,
} from "./body-since";

const entry = (date: string, v: Partial<BodyEntry> = {}): BodyEntry => ({
  id: date,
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

const today = "2026-12-06";
const entries = [
  entry("2026-08-01", { weight: 82, waist: 90 }),
  entry("2026-10-10", { weight: 80, waist: 88, byPro: true }),
  entry("2026-11-20", { weight: 79 }),
  entry("2026-12-01", { weight: 78.5, waist: 86 }),
];

describe("Cuerpo · fecha de corte (tanda 5)", () => {
  it("mismo día meses antes, ajustando a fin de mes", () => {
    expect(monthsBefore("2026-12-06", 1)).toBe("2026-11-06");
    expect(monthsBefore("2026-12-06", 3)).toBe("2026-09-06");
    expect(monthsBefore("2026-03-31", 1)).toBe("2026-02-28");
    expect(monthsBefore("2026-01-15", 1)).toBe("2025-12-15");
  });

  it("última medición del entrenador", () => {
    expect(lastProDate(entries)).toBe("2026-10-10");
    expect(lastProDate(entries.filter((e) => !e.byPro))).toBeNull();
  });

  it("fecha de inicio según la elección", () => {
    expect(sinceDate({ kind: "pro" }, entries, today)).toBe("2026-10-10");
    expect(sinceDate({ kind: "month" }, entries, today)).toBe("2026-11-06");
    expect(sinceDate({ kind: "3months" }, entries, today)).toBe("2026-09-06");
    expect(sinceDate({ kind: "all" }, entries, today)).toBeNull();
    expect(sinceDate({ kind: "date", date: "2026-11-01" }, entries, today)).toBe("2026-11-01");
    // Fechas futuras o inválidas: todo.
    expect(sinceDate({ kind: "date", date: "2027-01-01" }, entries, today)).toBeNull();
    expect(sinceDate({ kind: "date", date: "2026-02-30" }, entries, today)).toBeNull();
  });

  it("filtra los registros desde la fecha (incluida)", () => {
    expect(entriesSince(entries, "2026-10-10").map((e) => e.date)).toEqual(["2026-10-10", "2026-11-20", "2026-12-01"]);
    expect(entriesSince(entries, null)).toHaveLength(4);
  });

  it("las variaciones se calculan desde la fecha de corte", () => {
    const all = changesSince(entries);
    expect(all.find((c) => c.key === "weight")?.change).toBe(-3.5);
    const since = changesSince(entriesSince(entries, "2026-10-10"));
    expect(since.find((c) => c.key === "weight")).toMatchObject({ change: -1.5, first: { date: "2026-10-10", value: 80 } });
    expect(since.find((c) => c.key === "waist")?.change).toBe(-2);
    // Una sola medida en el rango: sin variación.
    expect(changesSince(entriesSince(entries, "2026-11-25"))).toEqual([]);
  });

  it("periodos de los gráficos desde la fecha", () => {
    expect(periodsSince("month", null, today)).toHaveLength(12);
    const months = periodsSince("month", "2026-10-10", today);
    expect(months.map((p) => p.from)).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    const weeks = periodsSince("week", "2026-11-20", today);
    expect(weeks[0]!.from).toBe("2026-11-16");
    expect(weeks.at(-1)!.from).toBe("2026-11-30");
    expect(periodsSince("month", "2010-01-01", today)).toHaveLength(60);
  });

  it("guarda y lee la elección", () => {
    expect(parseSinceChoice("3months")).toEqual({ kind: "3months" });
    expect(parseSinceChoice("date:2026-11-01")).toEqual({ kind: "date", date: "2026-11-01" });
    expect(parseSinceChoice("date:basura")).toEqual({ kind: "all" });
    expect(parseSinceChoice(null)).toEqual({ kind: "all" });
    expect(serializeSinceChoice({ kind: "date", date: "2026-11-01" })).toBe("date:2026-11-01");
  });
});

// ─────────────────────────────────────────────
// Importar recorrido (GPX / TCX)
// ─────────────────────────────────────────────
import { haversine } from "./activity";
import {
  buildImport,
  elevationGain,
  guessSport,
  importTrackText,
  isDuplicateActivity,
  parseTrackFile,
  thinTrack,
} from "./track-import";

/** Puntos hacia el norte cada `stepM` metros y `stepS` segundos desde 40,4168 N 3,7038 O. */
function line(n: number, stepM: number, stepS: number, t0: string, ele?: (i: number) => number) {
  const dLat = stepM / 111_195;
  return Array.from({ length: n }, (_, i) => ({
    lat: 40.4168 + i * dLat,
    lng: -3.7038,
    time: new Date(Date.parse(t0) + i * stepS * 1000).toISOString(),
    ele: ele ? ele(i) : undefined,
  }));
}

const gpx = (segs: ReturnType<typeof line>[], type = "running") => `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Open GPX Tracker" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>Fuera del trk</name></metadata>
  <trk><name>Carrera &amp; río</name><type>${type}</type>
  ${segs
    .map(
      (s) =>
        `<trkseg>${s
          .map((p) => `<trkpt lat="${p.lat}" lon="${p.lng}">${p.ele != null ? `<ele>${p.ele}</ele>` : ""}<time>${p.time}</time></trkpt>`)
          .join("\n")}</trkseg>`,
    )
    .join("\n")}
  </trk>
</gpx>`;

describe("Importar recorrido (tanda 5)", () => {
  it("lee un GPX: fecha, duración, distancia, tramos, nombre y deporte", () => {
    const a = line(11, 10, 5, "2026-11-30T07:00:00Z"); // 100 m en 50 s
    const b = line(6, 10, 5, "2026-11-30T07:10:00Z"); // 50 m en 25 s, tras un hueco
    const r = importTrackText(gpx([a, b]));
    if ("error" in r) throw new Error(r.error);
    expect(r.startedAt).toBe("2026-11-30T07:00:00.000Z");
    expect(r.durationSeconds).toBe(75); // el hueco entre tramos no cuenta
    expect(r.distanceM).toBe(150); // ni su distancia
    expect(r.track).toHaveLength(17);
    expect(r.track[11]![3]).toBe(1); // empieza tramo nuevo
    expect(r.sport).toBe("run");
    expect(r.name).toBe("Carrera & río");
    expect(r.elevationGainM).toBeNull();
  });

  it("aplica los filtros de la grabación: pasos < 4 m y velocidades > 25 m/s", () => {
    const pts = line(5, 10, 5, "2026-11-30T07:00:00Z");
    const jitter = { ...pts[2]!, lat: pts[2]!.lat + 1 / 111_195, time: new Date(Date.parse(pts[2]!.time) + 1000).toISOString() }; // 1 m
    const jump = { ...pts[4]!, lat: pts[4]!.lat + 0.01, time: new Date(Date.parse(pts[4]!.time) + 1000).toISOString() }; // ~1 km en 1 s
    const r = importTrackText(gpx([[pts[0]!, pts[1]!, pts[2]!, jitter, pts[3]!, pts[4]!, jump]]));
    if ("error" in r) throw new Error(r.error);
    expect(r.track).toHaveLength(5);
    expect(r.distanceM).toBe(40);
  });

  it("lee un TCX con altitud y deporte", () => {
    const pts = line(4, 20, 10, "2026-11-29T09:00:00Z", (i) => [600, 604, 603, 610][i]!);
    const tcx = `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
<Activities><Activity Sport="Biking"><Id>2026-11-29T09:00:00Z</Id><Lap StartTime="2026-11-29T09:00:00Z"><Track>
${pts.map((p) => `<Trackpoint><Time>${p.time}</Time><Position><LatitudeDegrees>${p.lat}</LatitudeDegrees><LongitudeDegrees>${p.lng}</LongitudeDegrees></Position><AltitudeMeters>${p.ele}</AltitudeMeters></Trackpoint>`).join("")}
</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
    const r = importTrackText(tcx);
    if ("error" in r) throw new Error(r.error);
    expect(r.sport).toBe("bike");
    expect(r.durationSeconds).toBe(30);
    expect(r.distanceM).toBe(60);
    // 600 → 604 (+4) → 603 (ruido) → 610 (+6)
    expect(r.elevationGainM).toBe(10);
  });

  it("desnivel con histéresis de 3 m", () => {
    const seg = [600, 601, 602, 601, 603, 606, 604, 601, 605].map((ele, i) => ({ lat: 0, lng: 0, time: i, ele }));
    // 600 → 603 (+3) → 606 (+3) → baja a 601 → 605 (+4)
    expect(elevationGain([seg])).toBe(10);
    expect(elevationGain([[{ lat: 0, lng: 0, time: 0, ele: null }]])).toBeNull();
  });

  it("errores: no es GPX, sin puntos, sin horas, demasiado corto", () => {
    expect(importTrackText("hola")).toEqual({ error: "format" });
    expect(importTrackText(`<gpx version="1.1"></gpx>`)).toEqual({ error: "empty" });
    expect(importTrackText(`<gpx><trk><trkseg><trkpt lat="40" lon="-3"/><trkpt lat="40.001" lon="-3"/></trkseg></trk></gpx>`)).toEqual({
      error: "no-time",
    });
    expect(importTrackText(gpx([line(3, 10, 2, "2026-11-30T07:00:00Z")]))).toEqual({ error: "too-short" });
  });

  it("GPX con prefijos de espacio de nombres y comillas simples", () => {
    const text = `<gpx:gpx xmlns:gpx="http://www.topografix.com/GPX/1/1"><gpx:trk><gpx:trkseg>
<gpx:trkpt lat='40.0' lon='-3.0'><gpx:time>2026-11-30T07:00:00Z</gpx:time></gpx:trkpt>
<gpx:trkpt lat='40.001' lon='-3.0'><gpx:time>2026-11-30T07:01:00Z</gpx:time></gpx:trkpt>
</gpx:trkseg></gpx:trk></gpx:gpx>`;
    const p = parseTrackFile(text);
    expect(p?.segments[0]).toHaveLength(2);
    const r = buildImport(p!);
    if ("error" in r) throw new Error(r.error);
    expect(r.durationSeconds).toBe(60);
    expect(Math.abs(r.distanceM - Math.round(haversine([40, -3], [40.001, -3])))).toBeLessThanOrEqual(1);
  });

  it("deporte a partir del archivo", () => {
    expect(guessSport("Running")).toBe("run");
    expect(guessSport("cycling")).toBe("bike");
    expect(guessSport("hiking")).toBe("walk");
    expect(guessSport("Other")).toBeNull();
    expect(guessSport(null)).toBeNull();
  });

  it("reduce recorridos demasiado largos conservando tramos y final", () => {
    const pts = Array.from({ length: 100 }, (_, i) => (i === 50 ? [0, i, i, 1] : [0, i, i]) as [number, number, number] | [number, number, number, 1]);
    const t = thinTrack(pts, 20);
    expect(t.length).toBeLessThanOrEqual(20);
    expect(t.some((p) => p[3])).toBe(true);
    expect(t.at(-1)![1]).toBe(99);
  });

  it("duplicados: misma hora de inicio (±1 min) y duración parecida", () => {
    const a = { startedAt: "2026-11-30T07:00:00Z", durationSeconds: 3600 };
    expect(isDuplicateActivity(a, { startedAt: "2026-11-30T07:00:40Z", durationSeconds: 3400 })).toBe(true);
    expect(isDuplicateActivity(a, { startedAt: "2026-11-30T07:02:00Z", durationSeconds: 3600 })).toBe(false);
    expect(isDuplicateActivity(a, { startedAt: "2026-11-30T07:00:00Z", durationSeconds: 2400 })).toBe(false);
    // Actividades cortas: margen mínimo de 1 min.
    expect(isDuplicateActivity({ startedAt: a.startedAt, durationSeconds: 300 }, { startedAt: a.startedAt, durationSeconds: 350 })).toBe(true);
  });
});
