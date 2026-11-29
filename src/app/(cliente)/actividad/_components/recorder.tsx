"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import {
  applyFix,
  elapsedSeconds,
  formatKm,
  paceText,
  sportOf,
  type TrackPoint,
} from "@/lib/logic/activity";
import { formatDuration } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { useHydrated } from "../../entrenar/_components/draft-store";
import { useWakeLock } from "../../entrenar/_components/session-effects";
import { saveRecordedActivity } from "../actions";
import { RouteMap } from "./route-map";
import { Stat } from "./stat";
import {
  clearTrack,
  loadTrack,
  saveTrack,
  useTrackStart,
  type TrackDraft,
} from "./track-store";
import { ghostBtn, primaryBtn } from "./ui";

type Gps = {
  status: "wait" | "ok" | "err";
  message?: string;
  accuracy?: number;
};

const DENIED =
  "Permiso de ubicación denegado. Actívalo en Ajustes del iPhone › Privacidad y seguridad › Localización › Sitios web de Safari (o la app de Pulso) y vuelve a esta pantalla.";

/** Grabación con GPS en primer plano (portada de v1): pausa con tramos, pantalla encendida y guardado. */
export function Recorder({ userId }: { userId: string }) {
  // El borrador vive en este móvil: se lee solo en el navegador. Cada grabación (su inicio)
  // monta un grabador nuevo; al guardarla o descartarla, el borrador desaparece.
  const hydrated = useHydrated();
  const start = useTrackStart(userId);
  if (!hydrated) {
    return (
      <p className="mt-4 text-muted-foreground" role="status">
        Preparando el GPS…
      </p>
    );
  }
  if (start === null) {
    return (
      <div className="mt-4 flex flex-col gap-3">
        <h1 className="font-heading text-[44px] leading-[0.95] font-bold tracking-[-0.01em] text-move">
          Actividad
        </h1>
        <p className="text-muted-foreground">
          No hay ninguna actividad en curso.
        </p>
        <Link href="/actividad" className={primaryBtn}>
          Ir a Actividad
        </Link>
      </div>
    );
  }
  return <RecorderInner key={start} userId={userId} />;
}

function RecorderInner({ userId }: { userId: string }) {
  const router = useRouter();
  const [t, setT] = useState<TrackDraft | null>(() => loadTrack(userId));
  const [gps, setGps] = useState<Gps>(() =>
    "geolocation" in navigator
      ? { status: "wait" }
      : { status: "err", message: "Este navegador no da acceso al GPS." },
  );
  const [now, setNow] = useState(() => Date.now());
  const [mapPoints, setMapPoints] = useState<TrackPoint[]>(
    () => t?.rec.points ?? [],
  );
  const [confirm, setConfirm] = useState<"discard" | "short" | null>(null);
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const tRef = useRef<TrackDraft | null>(t);
  const lastSave = useRef(0);
  /** true al guardar o descartar: a partir de ahí no se vuelve a escribir el borrador. */
  const doneRef = useRef(false);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const persist = useCallback(
    (d: TrackDraft) => {
      if (!doneRef.current) saveTrack(userId, d);
    },
    [userId],
  );

  const active = t !== null;

  // Lecturas del GPS mientras la pantalla está abierta.
  useEffect(() => {
    if (!active || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setGps({ status: "ok", accuracy: p.coords.accuracy });
        setT((prev) => {
          if (!prev) return prev;
          const r = applyFix(
            prev.rec,
            {
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              accuracy: p.coords.accuracy,
              timestamp: p.timestamp,
            },
            prev.paused,
          );
          if (!r.accepted) return prev;
          const next = { ...prev, rec: r.recording };
          if (Date.now() - lastSave.current > 10_000) {
            lastSave.current = Date.now();
            persist(next);
          }
          return next;
        });
      },
      (e) => {
        if (e.code === 1) setGps({ status: "err", message: DENIED });
        else setGps((g) => (g.status === "ok" ? g : { status: "wait" }));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active, persist]);

  // Reloj y mapa (el mapa se redibuja cada 3 s como en v1).
  useEffect(() => {
    if (!active) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const map = setInterval(
      () => setMapPoints(tRef.current?.rec.points ?? []),
      3000,
    );
    return () => {
      clearInterval(tick);
      clearInterval(map);
      if (tRef.current) persist(tRef.current);
    };
  }, [active, persist]);

  useWakeLock(!!t && !t.paused);

  const togglePause = useCallback(() => {
    setT((prev) => {
      if (!prev) return prev;
      const n = Date.now();
      const next: TrackDraft = prev.paused
        ? {
            ...prev,
            paused: false,
            since: n,
            rec: { ...prev.rec, gapNext: true },
          }
        : { ...prev, paused: true, acc: prev.acc + (n - prev.since) };
      persist(next);
      return next;
    });
  }, [persist]);

  function discard() {
    doneRef.current = true;
    clearTrack(userId);
    router.replace("/actividad");
  }

  function finish() {
    const cur = tRef.current;
    if (!cur) return;
    const seconds = Math.round(
      elapsedSeconds(cur.acc, cur.since, cur.paused, Date.now()),
    );
    if (seconds < 10) {
      setConfirm("short");
      return;
    }
    setError(undefined);
    // Al terminar, la grabación queda en pausa (si falla el guardado se puede reintentar).
    if (!cur.paused) togglePause();
    startSaving(async () => {
      const r = await saveRecordedActivity({
        sport: cur.sport,
        startedAt: new Date(cur.start).toISOString(),
        durationSeconds: seconds,
        track: cur.rec.points,
        notes: "",
      }).catch(() => ({
        ok: false as const,
        error:
          "Sin conexión. La actividad sigue guardada en este móvil: vuelve a pulsar «Terminar» cuando tengas cobertura.",
      }));
      if (!r.ok) return setError(r.error);
      doneRef.current = true;
      clearTrack(userId);
      router.replace(`/actividad/${r.id}?nueva=1`);
    });
  }

  if (!t) return null;

  const s = elapsedSeconds(t.acc, t.since, t.paused, Math.max(now, t.since));
  const [pv, pu] = paceText(t.sport, t.rec.distance, s);
  const gpsText =
    gps.status === "err"
      ? gps.message
      : gps.status !== "ok"
        ? "Buscando señal GPS…"
        : `${t.paused ? "En pausa · " : ""}GPS ±${Math.round(gps.accuracy ?? 0)} m`;
  const gpsColor =
    gps.status === "ok"
      ? "var(--food)"
      : gps.status === "err"
        ? "var(--warn)"
        : "var(--muted-ink)";

  return (
    <div className="flex flex-col gap-3">
      <header className="mt-2 mb-2">
        <h1 className="font-heading text-[44px] leading-[0.95] font-bold tracking-[-0.01em] text-move">
          {sportOf(t.sport).name}
        </h1>
        <p
          className="mt-1 flex items-start gap-2 text-[15px]"
          role="status"
          aria-live="polite"
        >
          <i
            aria-hidden
            className="mt-1.5 size-2.5 shrink-0 rounded-full"
            style={{ background: gpsColor }}
          />
          <span
            style={{ color: gps.status === "err" ? "var(--warn)" : undefined }}
          >
            {gpsText}
          </span>
        </p>
      </header>

      <div className="relative">
        <RouteMap
          points={mapPoints}
          live
          label="Recorrido en directo"
          className="relative h-[300px] overflow-hidden rounded-[18px] border border-line bg-surface-2"
        />
        {mapPoints.length < 2 ? (
          <p className="pointer-events-none absolute top-3 left-3 border border-line w-fit rounded-full bg-surface/90 px-3 py-1 text-sm text-muted-foreground">
            Esperando señal GPS…
          </p>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-2">
        <Stat
          value={formatDuration(s)}
          label="tiempo"
          big
          className="col-span-2"
        />
        <Stat value={formatKm(t.rec.distance)} label="km" />
        <Stat value={pv} label={pu || "ritmo"} />
      </dl>

      <FormMessage message={error} />

      <div className="flex gap-2">
        <button
          type="button"
          className={cn(t.paused ? primaryBtn : ghostBtn, "grow")}
          onClick={togglePause}
          disabled={saving}
        >
          {t.paused ? "Reanudar" : "Pausar"}
        </button>
        <button
          type="button"
          className={cn(primaryBtn, "grow")}
          onClick={finish}
          disabled={saving}
        >
          {saving ? "Guardando…" : "Terminar"}
        </button>
      </div>
      <button
        type="button"
        className={cn(ghostBtn, "text-warn")}
        onClick={() => setConfirm("discard")}
        disabled={saving}
      >
        Descartar
      </button>
      <p className="text-sm text-muted-foreground">
        No salgas de esta pantalla ni bloquees el móvil mientras grabas: el GPS
        de las webs se detiene en segundo plano.
      </p>

      <ConfirmSheet
        open={confirm !== null}
        title={
          confirm === "short"
            ? "La actividad dura menos de 10 segundos"
            : "¿Descartar esta actividad?"
        }
        description={
          confirm === "short"
            ? "Es demasiado corta para guardarla. ¿Quieres descartarla?"
            : "Se perderá el recorrido grabado."
        }
        confirmLabel="Descartar actividad"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          discard();
        }}
      />
    </div>
  );
}
