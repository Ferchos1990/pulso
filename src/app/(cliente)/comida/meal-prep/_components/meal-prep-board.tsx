"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet, Sheet } from "@/components/sheet";
import { addDays, formatKeyLong, formatKeyShort } from "@/lib/logic/dates";
import {
  foodsTotals,
  MAX_BATCH_INGREDIENTS,
  MAX_BATCH_SERVINGS,
  perServing,
  plannedDay,
  remainingServings,
  servingsLabel,
  weekDays,
  type PrepBatch,
  type PrepFood,
  type PrepSlot,
} from "@/lib/logic/meal-prep";
import { MEAL_LABEL, MEALS, type Goals, type Meal } from "@/lib/logic/nutrition";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { MacroBars } from "../../_components/day-totals";
import { NumField, TextField } from "../../_components/fields";
import { chipClass, dangerBtn, ghostBtn, panelClass, primaryBtn } from "../../_components/ui";
import type { FoodView } from "../../data";
import { clearSlot, clearWeek, copyPreviousWeek, deleteBatch, duplicateBatch, saveBatch, setSlot } from "../actions";
import { FoodListEditor } from "./food-list-editor";

type Result = { ok: true } | { ok: false; error: string };

type SheetState =
  | { kind: "slot"; day: string; meal: Meal }
  | { kind: "batch"; batch: PrepBatch | null }
  | { kind: "clear" }
  | null;

const STATUS_TEXT = { followed: "✓ Seguido", skipped: "Comió otra cosa" } as const;

/**
 * Meal prep de una semana: plan (lunes a domingo × desayuno, comida, cena) y lotes.
 * Lo usan el cliente (`clientId` = null) y su profesional (`clientId` = cliente; propone).
 */
export function MealPrepBoard({
  clientId,
  monday,
  today,
  slots,
  batches,
  usage,
  goals,
  foods,
  basePath,
  editable = true,
  forPro = false,
}: {
  clientId: string | null;
  monday: string;
  today: string;
  slots: PrepSlot[];
  batches: PrepBatch[];
  /** Raciones asignadas de cada lote en todas las semanas. */
  usage: { batchId: string; servings: number }[];
  goals: Goals;
  foods: FoodView[];
  /** Ruta de esta pantalla, para cambiar de semana (?semana=). */
  basePath: string;
  /** false: solo lectura (profesional sin permiso de asignar nutrición). */
  editable?: boolean;
  forPro?: boolean;
}) {
  const [sheet, setSheet] = useState<SheetState>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, start] = useTransition();
  const days = weekDays(monday);
  const thisMonday = weekDays(today)[0]!;
  const sep = basePath.includes("?") ? "&" : "?";
  const weekHref = (m: string) => (m === thisMonday ? basePath : `${basePath}${sep}semana=${m}`);
  const proposed = slots.filter((s) => s.proposedBy).length;

  function act(fn: () => Promise<Result & { count?: number; kept?: number }>, ok: (r: { count?: number; kept?: number }) => string, after?: () => void) {
    setError(undefined);
    setNotice(undefined);
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) return setError(r.error);
        setNotice(ok(r));
        after?.();
      } catch {
        setError("Sin conexión: no se ha guardado el cambio. Inténtalo de nuevo.");
      }
    });
  }

  const remaining = batches.map((b) => ({ b, left: remainingServings(b, usage) }));

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Cambiar de semana" className="flex items-center justify-between gap-2">
        <Link
          href={weekHref(addDays(monday, -7))}
          scroll={false}
          prefetch={forPro ? false : undefined}
          aria-label="Semana anterior"
          className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-2xl"
        >
          ‹
        </Link>
        <b className="text-center text-lg">
          {monday === thisMonday ? "Esta semana" : `Semana del ${formatKeyShort(monday)}`}
          <span className="block text-sm font-normal text-muted-foreground">
            {formatKeyShort(monday)} – {formatKeyShort(addDays(monday, 6))}
          </span>
        </b>
        <Link
          href={weekHref(addDays(monday, 7))}
          scroll={false}
          prefetch={forPro ? false : undefined}
          aria-label="Semana siguiente"
          className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-2xl"
        >
          ›
        </Link>
      </nav>

      {proposed && !forPro ? (
        <p className="rounded-xl border border-food/30 bg-food/10 p-3 text-sm">
          <b>Propuesto por {slots.find((s) => s.proposedBy)!.proposedBy}</b>: las tomas marcadas «Propuesto» las ha planificado tu
          profesional. Puedes cambiarlas cuando quieras.
        </p>
      ) : null}

      {editable ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={ghostBtn}
            disabled={pending}
            onClick={() =>
              act(
                () => copyPreviousWeek(clientId, { day: monday }),
                (r) => `Copiadas ${r.count} ${r.count === 1 ? "toma" : "tomas"} de la semana anterior (lo que ya tenías se mantiene).`,
              )
            }
          >
            Copiar semana anterior
          </button>
          <button type="button" className={ghostBtn} disabled={pending || !slots.length} onClick={() => setSheet({ kind: "clear" })}>
            Vaciar semana
          </button>
        </div>
      ) : null}
      <FormMessage message={error} />
      <FormMessage message={notice} ok />

      {remaining.length ? (
        <section aria-labelledby="quedan-title" className={panelClass}>
          <h2 id="quedan-title" className="mb-2 text-[15px] font-semibold">
            Raciones que quedan
          </h2>
          <ul className="flex flex-wrap gap-1.5">
            {remaining.map(({ b, left }) => (
              <li
                key={b.id}
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
                  left < 0 ? "bg-warn/12 text-warn" : left === 0 ? "bg-surface-2 text-muted-foreground" : "bg-food/12 text-food",
                )}
              >
                {b.name}: {left < 0 ? `faltan ${formatFixed(-left, 1)}` : `${formatFixed(left, Number.isInteger(left) ? 0 : 1)} de ${b.servings}`}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ol className="grid gap-3 lg:grid-cols-2">
        {days.map((day) => {
          const pd = plannedDay(day, slots, goals);
          const daySlots = slots.filter((s) => s.day === day);
          const stateText = pd.kcalState === "in" ? "Dentro del rango" : pd.kcalState === "low" ? "Por debajo del rango" : pd.kcalState === "high" ? "Por encima del rango" : null;
          return (
            <li key={day} className={cn(panelClass, day === today && "border-food/60")}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-heading text-[22px] font-bold first-letter:uppercase">
                  {day === today ? "Hoy" : formatKeyLong(day)}
                </h3>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {formatFixed(pd.totals.kcal)} / {formatFixed(goals.kcal)} kcal
                </span>
              </div>
              {pd.meals ? (
                <>
                  <p className="text-sm" style={{ color: pd.kcalState === "in" ? "var(--food)" : "var(--warn)" }}>
                    <b>{stateText}</b>{" "}
                    <span className="text-muted-foreground">
                      · aceptable {formatFixed(pd.band.min)}–{formatFixed(pd.band.max)} kcal
                    </span>
                  </p>
                  <MacroBars totals={pd.totals} target={goals} band={pd.band} label={`planificadas el ${formatKeyShort(day)}`} className="mt-2" />
                </>
              ) : null}
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
                {MEALS.map((meal) => {
                  const s = daySlots.find((x) => x.meal === meal);
                  const t = s ? foodsTotals(s.foods) : null;
                  const content = (
                    <>
                      <span className="w-20 shrink-0 text-sm font-semibold text-muted-foreground">{MEAL_LABEL[meal]}</span>
                      {s ? (
                        <span className="flex min-w-0 grow flex-col">
                          <span className="truncate font-semibold">{s.name}</span>
                          <span className="text-sm text-muted-foreground">
                            {s.batchId ? `${servingsLabel(s.servings)} · ` : ""}
                            {formatFixed(t!.kcal)} kcal · P {formatFixed(t!.protein)} g
                          </span>
                          <span className="flex flex-wrap gap-1">
                            {s.proposedBy ? (
                              <span className="rounded-full bg-food/12 px-2 text-xs font-semibold text-food">
                                {forPro ? "Propuesto" : `Propuesto por ${s.proposedBy}`}
                              </span>
                            ) : null}
                            {s.status ? (
                              <span
                                className={cn(
                                  "rounded-full px-2 text-xs font-semibold",
                                  s.status === "followed" ? "bg-food/12 text-food" : "bg-warn/12 text-warn",
                                )}
                              >
                                {STATUS_TEXT[s.status]}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      ) : (
                        <span className="grow text-muted-foreground">{editable ? "+ Planificar" : "—"}</span>
                      )}
                    </>
                  );
                  return (
                    <li key={meal}>
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => {
                            setError(undefined);
                            setNotice(undefined);
                            setSheet({ kind: "slot", day, meal });
                          }}
                          aria-label={`${MEAL_LABEL[meal]} ${day === today ? "de hoy" : `del ${formatKeyShort(day)}`}: ${s ? s.name : "planificar"}`}
                          className="flex min-h-14 w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2"
                        >
                          {content}
                        </button>
                      ) : (
                        <div className="flex min-h-14 items-center gap-2 px-3 py-2">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>

      <section aria-labelledby="lotes-title" className="mt-4">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 id="lotes-title" className="font-heading text-2xl font-bold">
            Lotes
          </h2>
          {editable ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center font-semibold text-food underline-offset-4 hover:underline"
              onClick={() => setSheet({ kind: "batch", batch: null })}
            >
              + Nuevo lote
            </button>
          ) : null}
        </div>
        {batches.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
            {remaining.map(({ b, left }) => {
              const ps = perServing(b);
              const inner = (
                <>
                  <span className="flex min-w-0 grow flex-col">
                    <span className="truncate font-semibold">{b.name}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {b.servings} raciones · por ración {formatFixed(ps.kcal)} kcal · P {formatFixed(ps.protein)} · H {formatFixed(ps.carbs)} · G{" "}
                      {formatFixed(ps.fat)} g
                    </span>
                    {b.proposedBy ? (
                      <span className="self-start rounded-full bg-food/12 px-2 text-xs font-semibold text-food">
                        {forPro ? "Propuesto por ti" : `Propuesto por ${b.proposedBy}`}
                      </span>
                    ) : null}
                  </span>
                  <span className={cn("shrink-0 text-sm font-semibold tabular-nums", left < 0 ? "text-warn" : "text-muted-foreground")}>
                    {left < 0 ? `faltan ${formatFixed(-left, 1)}` : `quedan ${formatFixed(left, Number.isInteger(left) ? 0 : 1)}`}
                  </span>
                </>
              );
              return (
                <li key={b.id}>
                  {editable ? (
                    <button
                      type="button"
                      className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2"
                      onClick={() => {
                        setError(undefined);
                        setNotice(undefined);
                        setSheet({ kind: "batch", batch: b });
                      }}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={cn(panelClass, "text-muted-foreground")}>
            {editable
              ? "Un lote es lo que cocinas de una vez para varios días: por ejemplo, «Pollo con arroz» con 5 raciones. Pulso calcula las kcal y macros de cada ración."
              : "No hay lotes."}
          </p>
        )}
      </section>

      <Sheet
        open={sheet?.kind === "slot"}
        onClose={() => setSheet(null)}
        title={sheet?.kind === "slot" ? `${MEAL_LABEL[sheet.meal]} · ${formatKeyShort(sheet.day)}` : "Planificar"}
      >
        {sheet?.kind === "slot" ? (
          <SlotEditor
            key={`${sheet.day}${sheet.meal}`}
            clientId={clientId}
            day={sheet.day}
            meal={sheet.meal}
            slot={slots.find((s) => s.day === sheet.day && s.meal === sheet.meal) ?? null}
            batches={remaining}
            foods={foods}
            onDone={(msg) => {
              setNotice(msg);
              setSheet(null);
            }}
            onNewBatch={() => setSheet({ kind: "batch", batch: null })}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={sheet?.kind === "batch"}
        onClose={() => setSheet(null)}
        title={sheet?.kind === "batch" && sheet.batch ? "Editar lote" : "Nuevo lote"}
      >
        {sheet?.kind === "batch" ? (
          <BatchEditor
            key={sheet.batch?.id ?? "nuevo"}
            clientId={clientId}
            batch={sheet.batch}
            foods={foods}
            planned={sheet.batch ? usage.filter((u) => u.batchId === sheet.batch!.id).length : 0}
            onDone={(msg) => {
              setNotice(msg);
              setSheet(null);
            }}
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        open={sheet?.kind === "clear"}
        title="¿Vaciar la semana?"
        description="Se quitará todo lo planificado esta semana. Las tomas que ya se marcaron como seguidas o no seguidas se conservan."
        confirmLabel="Vaciar semana"
        pending={pending}
        onCancel={() => setSheet(null)}
        onConfirm={() =>
          act(
            () => clearWeek(clientId, { day: monday }),
            (r) => (r.kept ? `Semana vaciada. Se ${r.kept === 1 ? "conserva 1 toma ya respondida" : `conservan ${r.kept} tomas ya respondidas`}.` : "Semana vaciada."),
            () => setSheet(null),
          )
        }
      />
    </div>
  );
}

/** Planificar una toma: raciones de un lote o una comida suelta. */
function SlotEditor({
  clientId,
  day,
  meal,
  slot,
  batches,
  foods,
  onDone,
  onNewBatch,
}: {
  clientId: string | null;
  day: string;
  meal: Meal;
  slot: PrepSlot | null;
  batches: { b: PrepBatch; left: number }[];
  foods: FoodView[];
  onDone: (msg: string) => void;
  onNewBatch: () => void;
}) {
  const [mode, setMode] = useState<"batch" | "loose">(slot && !slot.batchId ? "loose" : batches.length ? "batch" : "loose");
  const [batchId, setBatchId] = useState<string | null>(slot?.batchId ?? batches[0]?.b.id ?? null);
  const [servings, setServings] = useState(slot?.batchId ? slot.servings : 1);
  const [name, setName] = useState(slot && !slot.batchId ? slot.name : "");
  const [list, setList] = useState<PrepFood[]>(slot && !slot.batchId ? slot.foods : []);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const answered = slot?.status != null;

  const run = (fn: () => Promise<Result>, msg: string) =>
    start(async () => {
      setError(undefined);
      try {
        const r = await fn();
        if (!r.ok) return setError(r.error);
        onDone(msg);
      } catch {
        setError("Sin conexión: no se ha guardado el cambio. Inténtalo de nuevo.");
      }
    });

  const chosen = batches.find((x) => x.b.id === batchId);
  const ps = chosen ? perServing(chosen.b) : null;
  // Raciones que quedarían si se guarda (sin contar lo que ya tenía esta toma).
  const leftAfter = chosen ? chosen.left + (slot?.batchId === chosen.b.id ? slot.servings : 0) - servings : 0;

  return (
    <div className="flex flex-col gap-3">
      {answered ? (
        <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted-foreground">
          Esta toma ya está marcada como «{STATUS_TEXT[slot!.status!]}». Si la cambias, se borra esa marca (lo anotado en Comida no cambia).
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Qué planificar">
        {(
          [
            ["batch", "Ración de un lote"],
            ["loose", "Comida suelta"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            aria-pressed={mode === k}
            onClick={() => setMode(k)}
            className={cn(chipClass, "rounded-xl", mode === k && "border-food bg-food text-on-accent hover:bg-food")}
          >
            {l}
          </button>
        ))}
      </div>

      {mode === "batch" ? (
        batches.length ? (
          <>
            <ul className="flex flex-col gap-1.5" role="radiogroup" aria-label="Lote">
              {batches.map(({ b, left }) => {
                const p = perServing(b);
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={batchId === b.id}
                      onClick={() => setBatchId(b.id)}
                      className={cn(
                        "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left",
                        batchId === b.id ? "border-food bg-food/10" : "border-line hover:bg-surface-2",
                      )}
                    >
                      <span className="flex min-w-0 grow flex-col">
                        <span className="truncate font-semibold">{b.name}</span>
                        <span className="text-sm text-muted-foreground tabular-nums">
                          {formatFixed(p.kcal)} kcal · P {formatFixed(p.protein)} g por ración
                        </span>
                      </span>
                      <span className={cn("shrink-0 text-sm tabular-nums", left <= 0 ? "text-warn" : "text-muted-foreground")}>
                        quedan {formatFixed(left, Number.isInteger(left) ? 0 : 1)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div>
              <span className="text-[15px] font-semibold">Raciones</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Raciones">
                {[0.5, 1, 1.5, 2].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={servings === n}
                    onClick={() => setServings(n)}
                    className={cn(chipClass, servings === n && "border-food bg-food text-on-accent hover:bg-food")}
                  >
                    {String(n).replace(".", ",")}
                  </button>
                ))}
              </div>
            </div>
            {ps ? (
              <p className="text-sm text-muted-foreground tabular-nums">
                {servingsLabel(servings)}: {formatFixed(ps.kcal * servings)} kcal · P {formatFixed(ps.protein * servings)} · H{" "}
                {formatFixed(ps.carbs * servings)} · G {formatFixed(ps.fat * servings)} g
                {leftAfter < 0 ? <span className="block font-semibold text-warn">No quedan raciones suficientes de este lote.</span> : null}
              </p>
            ) : null}
            <button type="button" className="inline-flex min-h-11 items-center self-start font-semibold text-food underline-offset-4 hover:underline" onClick={onNewBatch}>
              + Nuevo lote
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">Aún no hay lotes. Crea uno con lo que vas a cocinar.</p>
            <button type="button" className={ghostBtn} onClick={onNewBatch}>
              + Nuevo lote
            </button>
          </div>
        )
      ) : (
        <>
          <TextField label="Nombre (opcional)" value={name} onChange={setName} placeholder="Ensalada de atún" />
          <FoodListEditor value={list} onChange={setList} foods={foods} max={MAX_BATCH_INGREDIENTS} />
        </>
      )}

      <FormMessage message={error} />
      <button
        type="button"
        className={primaryBtn}
        disabled={pending || (mode === "batch" && !chosen) || (mode === "loose" && !list.length)}
        onClick={() =>
          run(
            () =>
              mode === "batch"
                ? setSlot(clientId, { kind: "batch", day, meal, batchId, servings })
                : setSlot(clientId, { kind: "loose", day, meal, name, foods: list }),
            "Toma planificada.",
          )
        }
      >
        {pending ? "Guardando…" : "Guardar"}
      </button>
      {slot ? (
        <button type="button" className={cn(ghostBtn, "text-warn")} disabled={pending} onClick={() => run(() => clearSlot(clientId, { day, meal }), "Toma quitada del meal prep.")}>
          Quitar de esta toma
        </button>
      ) : null}
    </div>
  );
}

/** Crear o editar un lote: nombre, ingredientes con gramos y raciones. */
function BatchEditor({
  clientId,
  batch,
  foods,
  planned,
  onDone,
}: {
  clientId: string | null;
  batch: PrepBatch | null;
  foods: FoodView[];
  planned: number;
  onDone: (msg: string) => void;
}) {
  const [name, setName] = useState(batch?.name ?? "");
  const [servings, setServings] = useState(batch ? String(batch.servings) : "4");
  const [list, setList] = useState<PrepFood[]>(batch?.ingredients ?? []);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const n = Math.round(parseDecimal(servings));
  const ps = perServing({ ingredients: list, servings: n > 0 ? n : 1 });
  const canEdit = !batch || batch.editable;

  const run = (fn: () => Promise<Result>, msg: string) =>
    start(async () => {
      setError(undefined);
      try {
        const r = await fn();
        if (!r.ok) return setError(r.error);
        onDone(msg);
      } catch {
        setError("Sin conexión: no se ha guardado el cambio. Inténtalo de nuevo.");
      }
    });

  return (
    <div className="flex flex-col gap-3">
      {batch?.proposedBy ? (
        <span className="self-start rounded-full bg-food/12 px-2.5 py-0.5 text-sm font-semibold text-food">
          {canEdit ? `Propuesto por ${batch.proposedBy}` : `Propuesto por el cliente o por otro profesional: no puedes cambiarlo`}
        </span>
      ) : null}
      <TextField label="Nombre del lote" value={name} onChange={setName} placeholder="Pollo con arroz" />
      <div>
        <b className="text-[15px]">Ingredientes (del lote entero)</b>
        <div className="mt-1.5">
          <FoodListEditor value={list} onChange={setList} foods={foods} max={MAX_BATCH_INGREDIENTS} addLabel="+ Añadir ingrediente" totalLabel="Total del lote" />
        </div>
      </div>
      <NumField label={`Número de raciones (1–${MAX_BATCH_SERVINGS})`} value={servings} onChange={setServings} integer />
      {list.length && n > 0 ? (
        <div className="rounded-xl bg-food/10 p-3">
          <b>Por ración</b>
          <div className="text-xl font-semibold tabular-nums">
            {formatFixed(ps.kcal)} kcal · P {formatFixed(ps.protein)} · H {formatFixed(ps.carbs)} · G {formatFixed(ps.fat)} g
          </div>
        </div>
      ) : null}
      {batch && planned ? (
        <p className="text-sm text-muted-foreground">
          Al guardar se actualizan las tomas de hoy en adelante que usan este lote y aún no se han marcado.
        </p>
      ) : null}
      <FormMessage message={error} />
      {canEdit ? (
        <>
          <button
            type="button"
            className={primaryBtn}
            disabled={pending || !list.length}
            onClick={() => run(() => saveBatch(clientId, { id: batch?.id ?? null, name, servings: n, ingredients: list }), batch ? "Lote guardado." : "Lote creado.")}
          >
            {pending ? "Guardando…" : batch ? "Guardar cambios" : "Crear lote"}
          </button>
          {batch ? (
            confirm ? (
              <div className="flex flex-col gap-2 rounded-xl border border-warn/40 p-3">
                <p className="text-sm">
                  ¿Borrar «{batch.name}»?{planned ? " Las tomas ya planificadas con este lote se conservan." : ""}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className={ghostBtn} onClick={() => setConfirm(false)}>
                    Cancelar
                  </button>
                  <button type="button" className={dangerBtn} disabled={pending} onClick={() => run(() => deleteBatch(clientId, batch.id), "Lote borrado.")}>
                    Borrar lote
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={ghostBtn} disabled={pending} onClick={() => run(() => duplicateBatch(clientId, batch.id), "Lote duplicado.")}>
                  Duplicar
                </button>
                <button type="button" className={cn(ghostBtn, "text-warn")} onClick={() => setConfirm(true)}>
                  Borrar
                </button>
              </div>
            )
          ) : null}
        </>
      ) : (
        <button type="button" className={ghostBtn} disabled={pending} onClick={() => run(() => duplicateBatch(clientId, batch!.id), "Lote duplicado: ya puedes editar la copia.")}>
          Duplicar para editar
        </button>
      )}
    </div>
  );
}
