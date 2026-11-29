"use client";

import { Check, Ellipsis, Timer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ConfirmSheet, Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { madridToday } from "@/lib/logic/dates";
import {
  addSet,
  applyLastSets,
  buildSessionExercise,
  draftToPayload,
  moveItem,
  toggleSet,
  type DraftExercise,
  type WorkoutDraft,
} from "@/lib/logic/session";
import {
  afterSetAction,
  afterSetMessage,
  formatDuration,
  formatKg,
  REST_OPTIONS,
  restLabel,
  restOptionsFor,
  targetMinimum,
} from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { fetchLastSets, saveWorkout, updateRoutineRest } from "../actions";
import type { CatalogExercise } from "../data";
import { clearDraft, loadDraft, saveDraft, useDraft, useHydrated } from "./draft-store";
import { addPending } from "./pending-store";
import { ExercisePicker } from "./exercise-picker";
import { restDoneAlert, unlockAudio, useAudioUnlock, useWakeLock } from "./session-effects";
import { ghostBtn, inputClass, labelClass, panelClass, primaryBtn } from "./ui";
import { ScreenSkeleton } from "@/components/skeleton";

type Props = { userId: string; catalog: CatalogExercise[]; bell: boolean; defaultRest: number };

/** Carga el borrador guardado y muestra la sesión. */
export function Session(props: Props) {
  const hydrated = useHydrated();
  const stored = useDraft(props.userId);

  if (!hydrated) return <ScreenSkeleton cards={2} />;
  if (!stored) {
    return (
      <div className={panelClass}>
        <p className="mb-3">No tienes ningún entreno en curso.</p>
        <Button asChild className={cn(primaryBtn, "w-full")}>
          <Link href="/entrenar">Ir a Entrenar</Link>
        </Button>
      </div>
    );
  }
  // La sesión trabaja en memoria y va guardando el borrador. La clave (sid) hace que una
  // sesión nueva (o una edición) empiece de cero aunque Next conserve la pantalla anterior.
  return <SessionView key={stored.sid} {...props} initial={stored} />;
}

type Rest = { end: number; total: number; beeped: boolean };

function nowMs() {
  return Date.now();
}

function SessionView({ userId, catalog, bell, defaultRest, initial }: Props & { initial: WorkoutDraft }) {
  const router = useRouter();
  const [draft, setDraft] = useState<WorkoutDraft>(initial);
  const [now, setNow] = useState(nowMs);
  const [rest, setRest] = useState<Rest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [restPicker, setRestPicker] = useState(false);
  const [confirm, setConfirm] = useState<null | "discard" | "empty">(null);
  const [saving, startSaving] = useTransition();
  const leaving = useRef(false);
  const live = !draft.past;

  useAudioUnlock();
  useWakeLock(live);

  // «Anterior» de los ejercicios con los que empezó la sesión: se pide en segundo plano una vez
  // (si no hay conexión, se reintenta la próxima vez que se abra la sesión).
  const pendingKey = draft.pendingLast?.join(",") ?? "";
  useEffect(() => {
    if (!pendingKey) return;
    const ids = pendingKey.split(",");
    let cancelled = false;
    fetchLastSets(ids, draft.editId)
      .then((last) => {
        if (!cancelled) setDraft((d) => applyLastSets(d, last, ids));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pendingKey, draft.editId]);

  // Guarda el borrador en cada cambio (hasta terminar o descartar). Si el guardado ya no es
  // esta sesión (se terminó, descartó o se empezó otra), no lo resucita.
  useEffect(() => {
    if (leaving.current) return;
    if (loadDraft(userId)?.sid !== draft.sid) return;
    saveDraft(userId, draft);
  }, [draft, userId]);

  // Reloj de la sesión y del descanso. Al acabar el descanso: campana una vez
  // y la barra en verde durante 8 s.
  const restRef = useRef<Rest | null>(rest);
  useEffect(() => {
    restRef.current = rest;
  }, [rest]);
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = nowMs();
      setNow(t);
      const r = restRef.current;
      if (r && !r.beeped && t >= r.end) {
        restRef.current = { ...r, beeped: true };
        setRest(restRef.current);
        restDoneAlert(bell);
      } else if (r && r.beeped && t >= r.end + 8000) {
        restRef.current = null;
        setRest(null);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [bell]);

  // Mensajes breves.
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  function setExercise(index: number, fn: (e: DraftExercise) => DraftExercise) {
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e, i) => (i === index ? fn(e) : e)) }));
  }
  function setField(ei: number, si: number, field: "kg" | "reps" | "rpe", value: string) {
    setExercise(ei, (e) => ({ ...e, sets: e.sets.map((s, i) => (i === si ? { ...s, [field]: value } : s)) }));
  }

  function startRest(seconds: number) {
    if (seconds <= 0) return;
    const t = nowMs();
    setNow(t);
    setRest({ end: t + seconds * 1000, total: seconds, beeped: false });
  }

  function onToggle(ei: number, si: number) {
    unlockAudio();
    const ex = draft.exercises[ei];
    if (!ex) return;
    const wasDone = ex.sets[si]?.done;
    setExercise(ei, (e) => toggleSet(e, si));
    if (wasDone || !live) return;
    const action = afterSetAction(
      draft.exercises.map((e) => ({ name: e.name, restSeconds: e.restSeconds, superset: e.superset })),
      ei,
    );
    if (action.kind === "rest") startRest(action.seconds);
    else setToast(afterSetMessage(action));
  }

  function changeRest(ei: number, seconds: number) {
    const ex = draft.exercises[ei];
    if (!ex) return;
    setExercise(ei, (e) => ({ ...e, restSeconds: seconds }));
    // Cambiar el descanso durante la sesión lo guarda en la rutina (no al editar un entreno guardado).
    if (draft.routineId && ex.exerciseId && !draft.editId) {
      void updateRoutineRest(draft.routineId, ex.exerciseId, seconds)
        .then((r) => {
          if (!r.ok) setToast(r.error);
        })
        .catch(() => setToast("No hemos podido guardar el descanso en la rutina."));
    }
  }

  function moveExercise(ei: number, dir: -1 | 1) {
    setDraft((d) => ({ ...d, exercises: moveItem(d.exercises, ei, dir) }));
    setMenu(null);
  }

  function addExercise(e: CatalogExercise) {
    // Se añade al momento; «Anterior» llega detrás sin pisar lo que ya se haya escrito.
    const ex = buildSessionExercise({ exerciseId: e.id, name: e.name, sets: 3, reps: "", restSeconds: defaultRest }, []);
    setDraft((d) => ({ ...d, exercises: [...d.exercises, ex] }));
    fetchLastSets([e.id], draft.editId)
      .then((last) => setDraft((d) => applyLastSets(d, last, [], [ex.key])))
      .catch(() => {
        // sin conexión: sin "Anterior"
      });
  }

  function leave(to: string) {
    leaving.current = true;
    setRest(null);
    router.replace(to);
    clearDraft(userId);
  }

  function finish() {
    const result = draftToPayload(draft);
    if (!result.ok) {
      if (result.reason === "empty") setConfirm("empty");
      else setToast(result.message);
      return;
    }
    // Entreno nuevo: lleva una referencia del teléfono para poder reenviarlo sin duplicarlo.
    const payload = draft.editId ? result.payload : { ...result.payload, clientRef: draft.ref ?? crypto.randomUUID() };
    const keepOffline = () => {
      if (!payload.clientRef || !addPending(userId, { ...payload, clientRef: payload.clientRef })) {
        setToast("Sin conexión. Tu entreno sigue en este dispositivo: inténtalo de nuevo cuando tengas red.");
        return;
      }
      leave("/entrenar?pendiente=1");
    };
    startSaving(async () => {
      if (payload.clientRef && navigator.onLine === false) return keepOffline();
      try {
        const res = await saveWorkout(payload);
        if (!res.ok) {
          setToast(res.error);
          return;
        }
        leave(`/entrenar/historial/${res.id}?guardado=1`);
        router.refresh();
      } catch {
        // Sin red (o el servidor no responde): se guarda en el teléfono y se sube solo después.
        if (payload.clientRef) keepOffline();
        else setToast("Sin conexión. Tus cambios siguen en este dispositivo: inténtalo de nuevo cuando tengas red.");
      }
    });
  }

  const restLeft = rest ? Math.max(0, Math.ceil((rest.end - now) / 1000)) : 0;
  const menuEx = menu !== null ? (draft.exercises[menu] ?? null) : null;

  return (
    <div className="pb-24">
      {/* Cabecera */}
      <div className="sticky top-0 z-30 -mx-4 border-b border-line bg-background/95 px-4 pt-[calc(8px+env(safe-area-inset-top))] pb-3 backdrop-blur">
        {live ? (
          <div className="flex items-center gap-2">
            <div className="min-w-0 grow">
              <div className="truncate text-sm text-muted-foreground">{draft.name}</div>
              <div className="num text-[34px] leading-none font-bold" aria-label="Tiempo de entreno">
                {formatDuration((now - draft.startedAt) / 1000)}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="size-11 rounded-xl p-0"
              aria-label="Temporizador de descanso"
              onClick={() => setRestPicker(true)}
            >
              <Timer className="size-5" />
            </Button>
            <Button type="button" variant="outline" className="h-11 rounded-xl px-3" onClick={() => setConfirm("discard")}>
              Descartar
            </Button>
            <Button type="button" className={cn(primaryBtn, "h-11 px-3")} disabled={saving} onClick={finish}>
              {saving ? "Guardando…" : "Terminar"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="min-w-0 grow truncate text-sm text-muted-foreground">
                {draft.editId ? "Editando" : "Entreno pasado"} · {draft.name}
              </div>
              <Button type="button" variant="outline" className="h-11 rounded-xl px-3" onClick={() => setConfirm("discard")}>
                Descartar
              </Button>
              <Button type="button" className={cn(primaryBtn, "h-11 px-3")} disabled={saving} onClick={finish}>
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </div>
            <div className="grid grid-cols-[1.4fr_1fr_0.9fr] gap-2">
              <label className={labelClass}>
                <span className="sr-only">Fecha</span>
                <input
                  type="date"
                  aria-label="Fecha"
                  className={cn(inputClass, "h-11 px-2")}
                  max={madridToday()}
                  value={draft.past?.date ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, past: { ...d.past!, date: e.target.value } }))}
                />
              </label>
              <label className={labelClass}>
                <span className="sr-only">Hora</span>
                <input
                  type="time"
                  aria-label="Hora"
                  className={cn(inputClass, "h-11 px-2")}
                  value={draft.past?.time ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, past: { ...d.past!, time: e.target.value } }))}
                />
              </label>
              <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <input
                  inputMode="numeric"
                  aria-label="Duración en minutos"
                  className={cn(inputClass, "h-11")}
                  value={draft.past?.minutes ?? ""}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      past: { ...d.past!, minutes: e.target.value.replace(/\D/g, "").slice(0, 4) },
                    }))
                  }
                />
                min
              </label>
            </div>
          </div>
        )}
      </div>

      {!live ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Marca con ✓ las series que hiciste. Si dejas kg o reps vacíos, se usan los valores en gris.
        </p>
      ) : null}

      <details className={cn(panelClass, "mt-3")}>
        <summary className="min-h-6 cursor-pointer font-semibold">Calentamiento y RPE</summary>
        <p className="mt-2 text-sm text-muted-foreground">
          5 min de movilidad del tren que toca. En el primer ejercicio pesado, 2–3 series de aproximación (barra
          vacía, 50 %, 70 %, 85 %) que no se anotan. Trabaja en RPE 7–8: te quedan 2–3 repeticiones en recámara.
          No vayas al fallo salvo que la nota lo indique.
        </p>
      </details>

      {/* Ejercicios */}
      <div className="mt-3 flex flex-col gap-3">
        {draft.exercises.map((ex, ei) => (
          <section
            key={ex.key}
            aria-label={ex.name}
            className={cn(panelClass, "px-3", ex.superset && "border-l-4 border-l-gym")}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 grow">
                {ex.superset ? (
                  <div className="text-xs font-bold tracking-wide text-gym uppercase">Superserie {ex.superset}</div>
                ) : null}
                <h3 className="font-heading text-[22px] leading-tight font-bold">{ex.name}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {ex.target ? <span>Objetivo {ex.target}</span> : null}
                  <label className="inline-flex items-center gap-1">
                    <Timer className="size-4" aria-hidden />
                    <span className="sr-only">Descanso tras cada serie</span>
                    <select
                      className="h-9 rounded-lg border border-line bg-surface px-1.5 text-base text-ink"
                      value={ex.restSeconds}
                      onChange={(e) => changeRest(ei, Number(e.target.value))}
                    >
                      {restOptionsFor(ex.restSeconds).map((s) => (
                        <option key={s} value={s}>
                          {restLabel(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {ex.note ? <p className="mt-1.5 text-sm">{ex.note}</p> : null}
                {ex.alternative ? (
                  <p className="text-sm text-muted-foreground">Alternativa: {ex.alternative}</p>
                ) : null}
                {ex.tip ? (
                  <p className="mt-1.5 rounded-lg bg-gym/10 px-2.5 py-1.5 text-sm font-medium text-gym">{ex.tip}</p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                className="size-11 shrink-0 rounded-xl p-0"
                aria-label={`Opciones de ${ex.name}`}
                onClick={() => setMenu(ei)}
              >
                <Ellipsis className="size-5" />
              </Button>
            </div>

            <table className="mt-3 w-full table-fixed border-separate border-spacing-y-1 text-center">
              <thead>
                <tr className="text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="w-9">
                    Serie
                  </th>
                  <th scope="col" className="w-[68px]">
                    Anterior
                  </th>
                  <th scope="col">kg</th>
                  <th scope="col">Reps</th>
                  <th scope="col" className="w-[54px]">
                    RPE
                  </th>
                  <th scope="col" className="w-12">
                    <span className="sr-only">Hecha</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ex.sets.map((s, si) => (
                  <tr key={si} className={cn(s.done && "[&>td]:bg-gym/10")}>
                    <td className="num rounded-l-lg text-lg font-semibold">{si + 1}</td>
                    <td className="text-xs leading-tight text-muted-foreground">
                      {s.prev ? (
                        <>
                          {formatKg(s.prev.kg)}×{s.prev.reps}
                          {s.prev.rpe ? (
                            <>
                              <br />@{String(s.prev.rpe).replace(".", ",")}
                            </>
                          ) : null}
                        </>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="px-0.5">
                      <SetInput
                        label={`Kilos serie ${si + 1}`}
                        mode="decimal"
                        value={s.kg}
                        placeholder={s.prev ? formatKg(s.prev.kg) : ""}
                        onChange={(v) => setField(ei, si, "kg", v)}
                      />
                    </td>
                    <td className="px-0.5">
                      <SetInput
                        label={`Repeticiones serie ${si + 1}`}
                        mode="numeric"
                        value={s.reps}
                        placeholder={s.prev?.reps ? String(s.prev.reps) : targetMinimum(ex.target)}
                        onChange={(v) => setField(ei, si, "reps", v)}
                      />
                    </td>
                    <td className="px-0.5">
                      <SetInput
                        label={`RPE serie ${si + 1}`}
                        mode="decimal"
                        value={s.rpe}
                        placeholder="8"
                        onChange={(v) => setField(ei, si, "rpe", v)}
                      />
                    </td>
                    <td className="rounded-r-lg">
                      <button
                        type="button"
                        aria-label={`Marcar serie ${si + 1} hecha`}
                        aria-pressed={s.done}
                        onClick={() => onToggle(ei, si)}
                        className={cn(
                          "mx-auto grid size-11 place-items-center rounded-xl border-2",
                          s.done ? "border-gym bg-gym text-on-accent" : "border-line bg-surface",
                        )}
                      >
                        {s.done ? <Check className="size-5" strokeWidth={3} /> : null}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              type="button"
              className="mt-1 min-h-11 px-1 text-[15px] font-semibold text-gym"
              onClick={() => setExercise(ei, addSet)}
            >
              Añadir serie
            </button>
          </section>
        ))}
      </div>

      <Button type="button" variant="outline" className={cn(ghostBtn, "mt-4 w-full")} onClick={() => setPicker(true)}>
        Añadir ejercicio
      </Button>

      {/* Barra de descanso */}
      {rest && live ? (
        <div
          role="timer"
          aria-live="polite"
          className={cn(
            "fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-160 items-center gap-2 overflow-hidden px-4 py-2.5 text-on-accent shadow-lg",
            restLeft > 0 ? "bg-gym" : "bg-food",
          )}
        >
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 bg-black/15"
            style={{ width: `${Math.min(100, (1 - restLeft / rest.total) * 100)}%` }}
          />
          <div className="relative grow">
            <div className="text-sm opacity-90">{restLeft > 0 ? "Descanso" : "¡Siguiente serie!"}</div>
            <div className="num text-[30px] leading-none font-bold">{formatDuration(restLeft)}</div>
          </div>
          {[
            ["−15", -15],
            ["+15", 15],
          ].map(([label, delta]) => (
            <button
              key={label}
              type="button"
              aria-label={`${delta} segundos`}
              className="relative h-11 min-w-12 rounded-xl bg-white/20 px-2 font-semibold"
              onClick={() =>
                setRest((r) => {
                  if (!r) return r;
                  const end = r.end + Number(delta) * 1000;
                  return { end, total: Math.max(r.total, (end - nowMs()) / 1000), beeped: false };
                })
              }
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="relative h-11 rounded-xl bg-white/20 px-3 font-semibold"
            onClick={() => setRest(null)}
          >
            Saltar
          </button>
        </div>
      ) : null}

      {/* Avisos breves (superserie, errores) */}
      <div
        aria-live="assertive"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(140px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
      >
        {toast ? (
          <div className="max-w-sm rounded-xl bg-ink px-4 py-3 text-center text-[15px] font-medium text-background shadow-lg">
            {toast}
          </div>
        ) : null}
      </div>

      {/* Hojas */}
      <Sheet open={menuEx !== null} onClose={() => setMenu(null)} title={menuEx?.name ?? "Ejercicio"}>
        {menu !== null && menuEx ? (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className={ghostBtn}
                disabled={menu === 0}
                onClick={() => moveExercise(menu, -1)}
              >
                Subir
              </Button>
              <Button
                type="button"
                variant="outline"
                className={ghostBtn}
                disabled={menu === draft.exercises.length - 1}
                onClick={() => moveExercise(menu, 1)}
              >
                Bajar
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              className={ghostBtn}
              disabled={menuEx.sets.length <= 1}
              onClick={() => {
                setExercise(menu, (e) => ({ ...e, sets: e.sets.slice(0, -1) }));
                setMenu(null);
              }}
            >
              Quitar última serie
            </Button>
            <Button
              type="button"
              variant="destructive"
              className={ghostBtn}
              onClick={() => {
                setDraft((d) => ({ ...d, exercises: d.exercises.filter((_, i) => i !== menu) }));
                setMenu(null);
              }}
            >
              Quitar ejercicio
            </Button>
          </div>
        ) : null}
      </Sheet>

      <Sheet open={restPicker} onClose={() => setRestPicker(false)} title="Temporizador de descanso">
        <div className="grid grid-cols-4 gap-2">
          {REST_OPTIONS.filter((s) => s > 0).map((s) => (
            <Button
              key={s}
              type="button"
              variant="outline"
              className="num h-12 rounded-xl text-lg font-bold"
              onClick={() => {
                unlockAudio();
                setRestPicker(false);
                startRest(s);
              }}
            >
              {s < 60 ? `${s} s` : formatDuration(s)}
            </Button>
          ))}
        </div>
      </Sheet>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} catalog={catalog} onPick={addExercise} />

      <ConfirmSheet
        open={confirm === "discard"}
        title={draft.editId ? "¿Descartar los cambios?" : "¿Descartar este entreno?"}
        description={draft.editId ? "El entreno original se mantiene." : "No se guardará."}
        confirmLabel="Descartar"
        onCancel={() => setConfirm(null)}
        onConfirm={() => leave(draft.editId ? `/entrenar/historial/${draft.editId}` : "/entrenar")}
      />
      <ConfirmSheet
        open={confirm === "empty"}
        title="No has marcado ninguna serie"
        description="¿Descartar el entreno?"
        confirmLabel="Descartar entreno"
        onCancel={() => setConfirm(null)}
        onConfirm={() => leave(draft.editId ? `/entrenar/historial/${draft.editId}` : "/entrenar")}
      />
    </div>
  );
}

function SetInput({
  label,
  mode,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  mode: "decimal" | "numeric";
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      aria-label={label}
      inputMode={mode}
      enterKeyHint="next"
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      maxLength={6}
      onChange={(e) => onChange(e.target.value.replace(mode === "numeric" ? /[^\d]/g : /[^\d.,]/g, ""))}
      className="num h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-1 text-center text-lg text-ink outline-none placeholder:text-muted-foreground/60 focus-visible:border-gym focus-visible:ring-2 focus-visible:ring-gym/30"
    />
  );
}
