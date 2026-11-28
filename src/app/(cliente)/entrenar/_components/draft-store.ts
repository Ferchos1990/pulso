"use client";

import { useMemo, useSyncExternalStore } from "react";
import { isWorkoutDraft, type WorkoutDraft } from "@/lib/logic/session";

/**
 * Borrador de la sesión en curso en localStorage (permitido por CLAUDE.md como borrador temporal).
 * Va ligado al usuario para que no lo vea otra cuenta en el mismo dispositivo y se borra
 * al terminar o descartar el entreno.
 */
const key = (userId: string) => `pulso:entreno-en-curso:${userId}`;

const EVENT = "pulso:draft-change";

function readRaw(userId: string): string | null {
  try {
    return localStorage.getItem(key(userId));
  } catch {
    return null;
  }
}

function parse(raw: string | null): WorkoutDraft | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isWorkoutDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function loadDraft(userId: string): WorkoutDraft | null {
  return parse(readRaw(userId));
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

/** Borrador actual (null en el servidor y hasta hidratar). Se actualiza al guardarlo o borrarlo. */
export function useDraft(userId: string): WorkoutDraft | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(userId),
    () => null,
  );
  return useMemo(() => parse(raw), [raw]);
}

export function saveDraft(userId: string, draft: WorkoutDraft): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify(draft));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Sin espacio o almacenamiento bloqueado: la sesión sigue en memoria.
  }
}

export function clearDraft(userId: string): void {
  try {
    localStorage.removeItem(key(userId));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // nada que hacer
  }
}

const noop = () => () => {};

/** false durante el renderizado en servidor y la hidratación; true después. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
