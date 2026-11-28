"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { trackBounds, trackSegments, type TrackPoint } from "@/lib/logic/activity";

/*
 * Mapa del recorrido con MapLibre y teselas vectoriales de OpenFreeMap (datos de OpenStreetMap),
 * con su atribución visible. MapLibre se carga solo en el navegador y solo cuando hace falta.
 * Las teselas se piden a tiles.openfreemap.org: ese servidor ve qué zona del mapa se muestra.
 */

const STYLE = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

function prefersDark(): boolean {
  const forced = document.documentElement.dataset.theme;
  if (forced === "dark" || forced === "light") return forced === "dark";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function toGeoJSON(points: readonly TrackPoint[]): GeoJSON.FeatureCollection {
  const segs = trackSegments(points);
  const features: GeoJSON.Feature[] = segs
    .filter((s) => s.length > 1)
    .map((coordinates) => ({ type: "Feature", properties: { kind: "line" }, geometry: { type: "LineString", coordinates } }));
  const first = points[0];
  const last = points[points.length - 1];
  if (first) features.push({ type: "Feature", properties: { kind: "start" }, geometry: { type: "Point", coordinates: [first[1], first[0]] } });
  if (last && points.length > 1) {
    features.push({ type: "Feature", properties: { kind: "end" }, geometry: { type: "Point", coordinates: [last[1], last[0]] } });
  }
  return { type: "FeatureCollection", features };
}

export function RouteMap({
  points,
  live = false,
  className,
  label = "Mapa del recorrido",
}: {
  points: readonly TrackPoint[];
  /** En directo: sigue el último punto en lugar de encuadrar todo el recorrido. */
  live?: boolean;
  className?: string;
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pointsRef = useRef(points);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    pointsRef.current = points;
  }, [points]);

  // Crear el mapa una vez.
  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        if (cancelled || !box.current) return;
        // Worker copiado a public/ en cada build (scripts/copy-maplibre-worker.mjs).
        maplibre.setWorkerUrl(`/maplibre/maplibre-gl-worker.mjs?v=${maplibre.getVersion()}`);
        const pts = pointsRef.current;
        const b = trackBounds(pts);
        map = new maplibre.Map({
          container: box.current,
          style: prefersDark() ? STYLE.dark : STYLE.light,
          center: b ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2] : [-3.7, 40.4],
          zoom: b ? 14 : 4.5,
          attributionControl: { compact: true },
          cooperativeGestures: !live,
          dragRotate: false,
          pitchWithRotate: false,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText": "Usa Ctrl + rueda para hacer zoom en el mapa",
            "CooperativeGesturesHandler.MacHelpText": "Usa ⌘ + rueda para hacer zoom en el mapa",
            "CooperativeGesturesHandler.MobileHelpText": "Usa dos dedos para mover el mapa",
            "NavigationControl.ZoomIn": "Acercar",
            "NavigationControl.ZoomOut": "Alejar",
          },
        });
        mapRef.current = map;
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        map.on("error", () => {
          // Teselas que no cargan (sin conexión): el recorrido sigue dibujándose.
        });
        map.on("load", () => {
          if (cancelled || !map) return;
          const color = cssVar("--move", "#0B8486");
          const surface = cssVar("--surface", "#FFFFFF");
          map.addSource("route", { type: "geojson", data: toGeoJSON(pointsRef.current) });
          map.addLayer({
            id: "route-line",
            type: "line",
            source: "route",
            filter: ["==", ["get", "kind"], "line"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color, "line-width": 5 },
          });
          map.addLayer({
            id: "route-start",
            type: "circle",
            source: "route",
            filter: ["==", ["get", "kind"], "start"],
            paint: { "circle-radius": 6, "circle-color": surface, "circle-stroke-color": color, "circle-stroke-width": 3 },
          });
          map.addLayer({
            id: "route-end",
            type: "circle",
            source: "route",
            filter: ["==", ["get", "kind"], "end"],
            paint: { "circle-radius": 7, "circle-color": color, "circle-stroke-color": surface, "circle-stroke-width": 2 },
          });
          const bb = trackBounds(pointsRef.current);
          if (bb && !live) map.fitBounds(bb, { padding: 36, maxZoom: 16, duration: 0 });
          setReady(true);
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      mapRef.current = null;
      map?.remove();
    };
  }, [live]);

  // Actualizar el recorrido.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("route") as GeoJSONSource | undefined)?.setData(toGeoJSON(points));
    const last = points[points.length - 1];
    if (live && last) map.easeTo({ center: [last[1], last[0]], zoom: Math.max(map.getZoom(), 15), duration: 600 });
  }, [points, ready, live]);

  return (
    <div role="group" aria-label={label} className={className ?? "relative h-[300px] overflow-hidden rounded-[18px] border border-line bg-surface-2"}>
      <div ref={box} className="h-full w-full" />
      {failed ? (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-muted-foreground">
          No se ha podido cargar el mapa.
        </p>
      ) : null}
    </div>
  );
}
