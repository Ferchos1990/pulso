"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import {
  trackBounds,
  trackSegments,
  type TrackPoint,
} from "@/lib/logic/activity";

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

/** Sigue el modo claro/oscuro del sistema (o el forzado en <html data-theme>) para cambiar el mapa. */
function useDarkMode(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const update = () => setDark(prefersDark());
    update();
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener("change", update);
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      mq?.removeEventListener("change", update);
      obs.disconnect();
    };
  }, []);
  return dark;
}

function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
}

/** Mezcla dos colores hex: `t` = proporción de `b`. */
function mix(a: string, b: string, t: number): string {
  const p = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i]! - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * Tiñe el estilo base con los colores de Pulso: fondo de la app, agua con el turquesa de
 * Actividad y parques con el verde de Comida, muy suaves para que el recorrido destaque.
 */
function tintBaseStyle(map: MapLibreMap) {
  const bg = cssVar("--surface2", "#E2E5DD");
  const move = cssVar("--move", "#0B8486");
  const food = cssVar("--food", "#3B8A34");
  const ink = cssVar("--ink", "#17212B");
  for (const layer of map.getStyle().layers ?? []) {
    const id = layer.id.toLowerCase();
    try {
      if (layer.type === "background")
        map.setPaintProperty(layer.id, "background-color", bg);
      else if (layer.type === "fill" && id.includes("water"))
        map.setPaintProperty(layer.id, "fill-color", mix(bg, move, 0.22));
      else if (
        layer.type === "fill" &&
        /park|wood|grass|forest|landcover/.test(id)
      ) {
        map.setPaintProperty(layer.id, "fill-color", mix(bg, food, 0.14));
      } else if (layer.type === "fill" && id.includes("building")) {
        map.setPaintProperty(layer.id, "fill-color", mix(bg, ink, 0.07));
        map.setPaintProperty(
          layer.id,
          "fill-outline-color",
          mix(bg, ink, 0.12),
        );
      } else if (layer.type === "fill" && /landuse|residential/.test(id)) {
        map.setPaintProperty(layer.id, "fill-color", bg);
      }
    } catch {
      // Capa sin esa propiedad: se deja como viene.
    }
  }
}

function toGeoJSON(points: readonly TrackPoint[]): GeoJSON.FeatureCollection {
  const segs = trackSegments(points);
  const features: GeoJSON.Feature[] = segs
    .filter((s) => s.length > 1)
    .map((coordinates) => ({
      type: "Feature",
      properties: { kind: "line" },
      geometry: { type: "LineString", coordinates },
    }));
  const first = points[0];
  const last = points[points.length - 1];
  if (first)
    features.push({
      type: "Feature",
      properties: { kind: "start" },
      geometry: { type: "Point", coordinates: [first[1], first[0]] },
    });
  if (last && points.length > 1) {
    features.push({
      type: "Feature",
      properties: { kind: "end" },
      geometry: { type: "Point", coordinates: [last[1], last[0]] },
    });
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
  const dark = useDarkMode();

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
        maplibre.setWorkerUrl(
          `/maplibre/maplibre-gl-worker.mjs?v=${maplibre.getVersion()}`,
        );
        const pts = pointsRef.current;
        const b = trackBounds(pts);
        map = new maplibre.Map({
          container: box.current,
          style: dark ? STYLE.dark : STYLE.light,
          center: b
            ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]
            : [-3.7, 40.4],
          zoom: b ? 14 : 4.5,
          attributionControl: { compact: true },
          cooperativeGestures: !live,
          dragRotate: false,
          pitchWithRotate: false,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText":
              "Usa Ctrl + rueda para hacer zoom en el mapa",
            "CooperativeGesturesHandler.MacHelpText":
              "Usa ⌘ + rueda para hacer zoom en el mapa",
            "CooperativeGesturesHandler.MobileHelpText":
              "Usa dos dedos para mover el mapa",
            "NavigationControl.ZoomIn": "Acercar",
            "NavigationControl.ZoomOut": "Alejar",
          },
        });
        mapRef.current = map;
        map.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );
        map.on("error", () => {
          // Teselas que no cargan (sin conexión): el recorrido sigue dibujándose.
        });
        map.on("load", () => {
          if (cancelled || !map) return;
          tintBaseStyle(map);
          const color = cssVar("--move", "#0B8486");
          const surface = cssVar("--surface", "#FFFFFF");
          map.addSource("route", {
            type: "geojson",
            data: toGeoJSON(pointsRef.current),
          });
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
            paint: {
              "circle-radius": 6,
              "circle-color": surface,
              "circle-stroke-color": color,
              "circle-stroke-width": 3,
            },
          });
          map.addLayer({
            id: "route-end",
            type: "circle",
            source: "route",
            filter: ["==", ["get", "kind"], "end"],
            paint: {
              "circle-radius": 7,
              "circle-color": color,
              "circle-stroke-color": surface,
              "circle-stroke-width": 2,
            },
          });
          const bb = trackBounds(pointsRef.current);
          if (bb && !live)
            map.fitBounds(bb, { padding: 36, maxZoom: 16, duration: 0 });
          setReady(true);
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      mapRef.current = null;
      setReady(false);
      map?.remove();
    };
  }, [live, dark]);

  // Actualizar el recorrido.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("route") as GeoJSONSource | undefined)?.setData(
      toGeoJSON(points),
    );
    const last = points[points.length - 1];
    if (live && last)
      map.easeTo({
        center: [last[1], last[0]],
        zoom: Math.max(map.getZoom(), 15),
        duration: 600,
      });
  }, [points, ready, live]);

  return (
    <div
      role="group"
      aria-label={label}
      className={`pulso-map ${className ?? "relative h-[300px] overflow-hidden rounded-[18px] border border-line bg-surface-2"}`}
    >
      <div ref={box} className="h-full w-full" />
      {failed ? (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-muted-foreground">
          No se ha podido cargar el mapa.
        </p>
      ) : null}
    </div>
  );
}
