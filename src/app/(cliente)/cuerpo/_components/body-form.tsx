"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet, Sheet } from "@/components/sheet";
import { madridToday } from "@/lib/logic/dates";
import { MEASURES, SKINFOLD_MEASURES, SKINFOLD_SITES, skinfoldSum, type BodyEntry, type SkinfoldSite } from "@/lib/logic/body";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { deleteBodyEntry, saveBodyEntry, type ActionResult } from "../actions";
import { ghostBtn, inputClass, labelClass, primaryBtn } from "./ui";

/** peso = solo peso · medidas = % graso, perímetros y pliegues · todo = formulario completo. */
export type BodyFormMode = "weight" | "measures" | "all";

type Values = Record<string, string>;

/** Acciones alternativas (panel profesional: mediciones en consulta de un cliente). */
export type BodyActions = {
  save: (input: unknown) => Promise<ActionResult>;
  remove: (id: string) => Promise<ActionResult>;
};

const show = (v: number | null | undefined) => (v == null ? "" : formatFixed(v, v % 1 ? 1 : 0));

function initial(entry: BodyEntry | null): Values {
  const v: Values = { date: entry?.date ?? madridToday(), notes: entry?.notes ?? "" };
  for (const m of MEASURES) if (m.key !== "sum") v[m.key] = show(entry ? (entry[m.key as keyof BodyEntry] as number | null) : null);
  for (const k of SKINFOLD_SITES) v[k] = show(entry?.skinfolds[k]);
  return v;
}

const nullable = (s: string | undefined) => {
  const n = parseDecimal(s);
  return n > 0 ? n : null;
};

/** Hoja para registrar o editar peso y medidas. */
export function BodyFormSheet({
  open,
  mode,
  entry,
  onClose,
  onMode,
  actions,
}: {
  open: boolean;
  mode: BodyFormMode;
  entry: BodyEntry | null;
  onClose: () => void;
  onMode: (m: BodyFormMode) => void;
  actions?: BodyActions;
}) {
  const title = entry
    ? "Editar registro"
    : actions
      ? "Medición en consulta"
      : mode === "weight"
        ? "Registrar peso"
        : mode === "measures"
          ? "Registrar medidas"
          : "Registrar peso y medidas";
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open ? (
        <BodyForm key={`${entry?.id ?? "new"}-${mode}`} mode={entry ? "all" : mode} entry={entry} onDone={onClose} onMode={onMode} actions={actions} />
      ) : null}
    </Sheet>
  );
}

function BodyForm({
  mode,
  entry,
  onDone,
  onMode,
  actions,
}: {
  mode: BodyFormMode;
  entry: BodyEntry | null;
  onDone: () => void;
  onMode: (m: BodyFormMode) => void;
  actions?: BodyActions;
}) {
  const save = actions?.save ?? saveBodyEntry;
  const del = actions?.remove ?? deleteBodyEntry;
  const router = useRouter();
  const [v, setV] = useState<Values>(() => initial(entry));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fields = MEASURES.filter((m) => m.key !== "sum" && (mode === "all" || (mode === "weight") === (m.key === "weight")));
  const folds = mode !== "weight";
  const sum = skinfoldSum(Object.fromEntries(SKINFOLD_SITES.map((k) => [k, nullable(v[k])])) as Record<SkinfoldSite, number | null>);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    const payload = {
      id: entry?.id ?? null,
      date: v.date,
      weight: nullable(v.weight),
      fat: nullable(v.fat),
      waist: nullable(v.waist),
      chest: nullable(v.chest),
      hip: nullable(v.hip),
      arm: nullable(v.arm),
      thigh: nullable(v.thigh),
      skinfolds: Object.fromEntries(SKINFOLD_SITES.map((k) => [k, nullable(v[k])])),
      notes: v.notes ?? "",
    };
    startTransition(async () => {
      const r = await save(payload);
      if (!r.ok) return setError(r.error);
      onDone();
      router.refresh();
    });
  }

  function remove() {
    if (!entry) return;
    startTransition(async () => {
      const r = await del(entry.id);
      setConfirmDelete(false);
      if (!r.ok) return setError(r.error);
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      {entry?.byPro && !actions ? (
        <p className="rounded-xl bg-body/10 px-3 py-2 text-sm">Registrado por tu profesional en consulta.</p>
      ) : null}
      {actions ? (
        <p className="rounded-xl bg-body/10 px-3 py-2 text-sm">
          Queda en el historial del cliente como «en consulta». Él puede verla, editarla y borrarla.
        </p>
      ) : null}
      <label className={labelClass}>
        Fecha
        <input type="date" className={inputClass} max={madridToday()} value={v.date} onChange={set("date")} required />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((m) => (
          <label key={m.key} className={labelClass}>
            {m.label} ({m.unit})
            <input inputMode="decimal" autoComplete="off" className={inputClass} value={v[m.key] ?? ""} onChange={set(m.key)} />
          </label>
        ))}
      </div>
      {folds ? (
        <fieldset className="mt-1 flex flex-col gap-3">
          <legend className="mb-1 text-lg font-bold">Pliegues ISAK (mm)</legend>
          <p className="-mt-1 text-sm text-muted-foreground">
            {actions ? "Los 8 pliegues del protocolo ISAK." : "Los 8 pliegues de tu informe."} La suma se calcula sola.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {SKINFOLD_MEASURES.map((m) => (
              <label key={m.key} className={labelClass}>
                {m.label}
                <input inputMode="decimal" autoComplete="off" className={inputClass} value={v[m.key] ?? ""} onChange={set(m.key)} />
              </label>
            ))}
          </div>
          <p className="text-[15px]" aria-live="polite">
            Suma de pliegues: <b className="tabular-nums">{sum == null ? "–" : `${formatFixed(sum, 1)} mm`}</b>
          </p>
        </fieldset>
      ) : null}
      {mode === "all" ? (
        <label className={labelClass}>
          Notas
          <textarea className={cn(inputClass, "h-20 py-2")} value={v.notes ?? ""} onChange={set("notes")} maxLength={1000} />
        </label>
      ) : null}
      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending ? "Guardando…" : "Guardar"}
      </button>
      {!entry && mode !== "all" ? (
        <button type="button" className="min-h-11 font-semibold text-body underline-offset-4 hover:underline" onClick={() => onMode("all")}>
          {mode === "weight" ? "Añadir también medidas" : "Añadir también el peso"}
        </button>
      ) : null}
      {entry ? (
        <button type="button" className={cn(ghostBtn, "text-warn")} disabled={pending} onClick={() => setConfirmDelete(true)}>
          Borrar registro
        </button>
      ) : null}
      <ConfirmSheet
        open={confirmDelete}
        title="¿Borrar este registro?"
        description="Se borrarán el peso y las medidas de ese día. No se puede deshacer."
        confirmLabel="Borrar registro"
        pending={pending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
      />
    </form>
  );
}
