"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  isSportId,
  parseTrack,
  type Recording,
  type SportId,
} from "@/lib/logic/activity";

/**
 * Actividad en curso guardada en localStorage solo como borrador temporal (CLAUDE.md, regla 7):
 * permite recuperar la grabación si el navegador recarga la página. Va ligada al usuario y se
 * borra al guardar o descartar la actividad.
 */
export type TrackDraft = {
  sport: SportId;
  /** Inicio (ms). */
  start: number;
  /** Tiempo en movimiento acumulado hasta la última pausa (ms). */
  acc: number;
  /** Última reanudación (ms). */
  since: number;
  paused: boolean;
  rec: Recording;
  /** Última vez (ms) que la página estaba viva grabando; sirve para detectar huecos al recargar. */
  alive: number;
  /** Huecos por bloqueo detectados y duración del último (ms). */
  gaps: number;
  lastGapMs: number;
};

const key = (userId: string) => `pulso:actividad-en-curso:${userId}`;
const EVENT = "pulso:track-change";

function readRaw(userId: string): string | null {
  try {
    return localStorage.getItem(key(userId));
  } catch {
    return null;
  }
}

function parse(raw: string | null): TrackDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<TrackDraft> | null;
    if (
      !d ||
      !isSportId(d.sport) ||
      typeof d.start !== "number" ||
      typeof d.acc !== "number" ||
      typeof d.since !== "number"
    )
      return null;
    const rec = d.rec as Partial<Recording> | undefined;
    return {
      sport: d.sport,
      start: d.start,
      acc: d.acc,
      since: d.since,
      paused: !!d.paused,
      alive: typeof d.alive === "number" ? d.alive : d.since,
      gaps: Number(d.gaps) || 0,
      lastGapMs: Number(d.lastGapMs) || 0,
      rec: {
        points: parseTrack(rec?.points),
        distance: Number(rec?.distance) || 0,
        gapNext: !!rec?.gapNext,
      },
    };
  } catch {
    return null;
  }
}

/** Grabación nueva (se guarda al pulsar «Empezar con GPS»). */
export function newTrackDraft(sport: SportId): TrackDraft {
  const start = Date.now();
  return {
    sport,
    start,
    acc: 0,
    since: start,
    paused: false,
    rec: { points: [], distance: 0, gapNext: false },
    alive: start,
    gaps: 0,
    lastGapMs: 0,
  };
}

export function loadTrack(userId: string): TrackDraft | null {
  return parse(readRaw(userId));
}

export function saveTrack(userId: string, draft: TrackDraft): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify(draft));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Sin espacio: la grabación sigue en memoria.
  }
}

export function clearTrack(userId: string): void {
  try {
    localStorage.removeItem(key(userId));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // nada
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** Deporte de la actividad en curso (null si no hay o hasta hidratar). */
export function useTrackInProgress(userId: string): SportId | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(userId),
    () => null,
  );
  return useMemo(() => parse(raw)?.sport ?? null, [raw]);
}

/** Inicio (ms) de la grabación en curso: identifica cada grabación. null si no hay. */
export function useTrackStart(userId: string): number | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(userId),
    () => null,
  );
  return useMemo(() => parse(raw)?.start ?? null, [raw]);
}
