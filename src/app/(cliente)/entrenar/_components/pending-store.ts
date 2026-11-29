"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { WorkoutPayload } from "@/lib/logic/session";

/**
 * Entrenos terminados sin conexión, pendientes de subir (tanda 4).
 *
 * Viven en localStorage como borrador temporal (CLAUDE.md, regla 7): solo hasta que el servidor
 * confirma que los ha guardado, y ligados al usuario para que otra cuenta del mismo teléfono no
 * los vea ni los suba. Cada entreno lleva su `clientRef`: si se envía dos veces, el servidor
 * devuelve el que ya tenía (índice único en workouts.client_ref) en lugar de duplicarlo.
 */
const key = (userId: string) => `pulso:entrenos-pendientes:${userId}`;
const EVENT = "pulso:pending-change";
const MAX = 30;

export type PendingWorkout = { ref: string; savedAt: number; payload: WorkoutPayload & { clientRef: string } };

function readRaw(userId: string): string | null {
  try {
    return localStorage.getItem(key(userId));
  } catch {
    return null;
  }
}

function parse(raw: string | null): PendingWorkout[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x): x is PendingWorkout =>
        !!x && typeof x === "object" && typeof (x as PendingWorkout).ref === "string" && typeof (x as PendingWorkout).payload === "object",
    );
  } catch {
    return [];
  }
}

function write(userId: string, list: PendingWorkout[]): boolean {
  try {
    if (list.length) localStorage.setItem(key(userId), JSON.stringify(list.slice(-MAX)));
    else localStorage.removeItem(key(userId));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

export function loadPending(userId: string): PendingWorkout[] {
  return parse(readRaw(userId));
}

/** Guarda un entreno para subirlo después. Devuelve false si el teléfono no deja guardarlo. */
export function addPending(userId: string, payload: WorkoutPayload & { clientRef: string }): boolean {
  const list = loadPending(userId).filter((p) => p.ref !== payload.clientRef);
  list.push({ ref: payload.clientRef, savedAt: Date.now(), payload });
  return write(userId, list);
}

export function removePending(userId: string, ref: string): void {
  write(
    userId,
    loadPending(userId).filter((p) => p.ref !== ref),
  );
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

/** Entrenos pendientes (lista vacía en el servidor y hasta hidratar). */
export function usePending(userId: string): PendingWorkout[] {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(userId),
    () => null,
  );
  return useMemo(() => parse(raw), [raw]);
}
