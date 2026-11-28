"use client";

import { useEffect } from "react";

/*
 * Sonido y pantalla durante el entreno (portado de Pulso v1).
 * iOS solo deja sonar el audio web tras un toque: se desbloquea en el primer toque
 * y se pide el modo «reproducción» para que suene aunque el iPhone esté en silencio.
 */

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

let audioCtx: AudioContext | null = null;

export function unlockAudio() {
  try {
    const nav = navigator as AudioSessionNavigator;
    if (nav.audioSession && nav.audioSession.type !== "playback") nav.audioSession.type = "playback";
    const Ctx = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx ?? new Ctx();
    if (audioCtx.state === "suspended") void audioCtx.resume();
  } catch {
    // sin audio: no pasa nada
  }
}

/** Campana: dos golpes con armónicos que se apagan poco a poco. */
export function playBell() {
  unlockAudio();
  const ctx = audioCtx;
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + 0.02;
    for (const off of [0, 1.1]) {
      for (const [f, a, d] of [
        [880, 1, 2.6],
        [1760, 0.45, 1.6],
        [2637, 0.22, 1.0],
        [1318, 0.18, 2.0],
        [3520, 0.08, 0.6],
      ] as const) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(0.4 * a, t0 + off + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + d);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0 + off);
        o.stop(t0 + off + d + 0.05);
      }
    }
  } catch {
    // nada
  }
}

/** Aviso de fin de descanso: campana (si está activada) y vibración donde exista. */
export function restDoneAlert(bell: boolean) {
  if (bell) playBell();
  try {
    navigator.vibrate?.([300, 150, 300]);
  } catch {
    // nada
  }
}

/** Desbloquea el audio en cada toque mientras la sesión está abierta. */
export function useAudioUnlock() {
  useEffect(() => {
    const opts = { passive: true } as const;
    document.addEventListener("pointerdown", unlockAudio, opts);
    document.addEventListener("touchend", unlockAudio, opts);
    return () => {
      document.removeEventListener("pointerdown", unlockAudio);
      document.removeEventListener("touchend", unlockAudio);
    };
  }, []);
}

/** Mantiene la pantalla encendida (Wake Lock) y la vuelve a pedir al volver a la app. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        if (document.visibilityState !== "visible") return;
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) void l.release();
        else lock = l;
      } catch {
        // El sistema puede negarlo (batería baja): seguimos sin él.
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
