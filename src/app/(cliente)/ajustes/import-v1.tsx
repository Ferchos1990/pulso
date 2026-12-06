"use client";

import { useRef, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { buildBatches, parseV1File, type ImportBatch, type ImportPlan } from "@/lib/logic/import-v1";
import { importV1Batch, importV1Settings } from "./import-actions";

const ghost =
  "inline-flex h-12 items-center justify-center rounded-xl border border-line px-4 text-base font-semibold hover:bg-surface-2 disabled:opacity-60";
const primary =
  "inline-flex h-12 items-center justify-center rounded-xl bg-ink px-4 text-base font-semibold text-surface hover:bg-ink/90 disabled:opacity-60";

/** Un archivo de copia del v1 razonable pesa unos pocos MB; por encima, probablemente no lo es. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;

const nf = new Intl.NumberFormat("es-ES");

type Phase =
  | { step: "pick"; error?: string }
  | { step: "review"; plan: ImportPlan; fileName: string }
  | { step: "importing"; plan: ImportPlan; done: number; total: number }
  | { step: "failed"; plan: ImportPlan; error: string; from: number; inserted: number }
  | { step: "done"; inserted: number; existing: number; plan: "created" | "kept" | "none"; goals: boolean };

/**
 * «Importar desde Pulso v1»: el archivo se lee y convierte en el navegador (no se guarda
 * en ningún sitio), se enseña un resumen y, al confirmar, se envía por lotes con la sesión
 * del usuario. Repetir la importación no duplica nada (se usan los ids originales).
 */
export function ImportV1() {
  const [phase, setPhase] = useState<Phase>({ step: "pick" });
  const inputRef = useRef<HTMLInputElement>(null);
  // Los lotes se calculan una vez por archivo.
  const batchesRef = useRef<ImportBatch[]>([]);

  function reset(error?: string) {
    batchesRef.current = [];
    if (inputRef.current) inputRef.current.value = "";
    setPhase({ step: "pick", error });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return reset("El archivo es demasiado grande para ser una copia de Pulso v1.");
    let content: string;
    try {
      content = await file.text();
    } catch {
      return reset("No hemos podido leer el archivo.");
    }
    const r = parseV1File(content);
    if (!r.ok) return reset(r.error);
    batchesRef.current = buildBatches(r.plan.rows);
    setPhase({ step: "review", plan: r.plan, fileName: file.name });
  }

  async function run(plan: ImportPlan, from: number, insertedBefore: number) {
    const batches = batchesRef.current;
    const total = batches.reduce((n, b) => n + b.rows.length, 0) + 1; // +1: objetivos y ajustes
    let done = batches.slice(0, from).reduce((n, b) => n + b.rows.length, 0);
    let inserted = insertedBefore;
    setPhase({ step: "importing", plan, done, total });

    for (let i = from; i < batches.length; i++) {
      const b = batches[i]!;
      let r: Awaited<ReturnType<typeof importV1Batch>>;
      try {
        r = await importV1Batch(b);
      } catch {
        r = { ok: false, error: "Se ha perdido la conexión. Vuelve a intentarlo: lo ya importado no se duplicará." };
      }
      if (!r.ok) return setPhase({ step: "failed", plan, error: r.error, from: i, inserted });
      inserted += r.inserted;
      done += b.rows.length;
      setPhase({ step: "importing", plan, done, total });
    }

    let s: Awaited<ReturnType<typeof importV1Settings>>;
    try {
      s = await importV1Settings(plan.settings);
    } catch {
      s = { ok: false, error: "Se ha perdido la conexión. Vuelve a intentarlo: lo ya importado no se duplicará." };
    }
    if (!s.ok) return setPhase({ step: "failed", plan, error: s.error, from: batches.length, inserted });
    const records = total - 1;
    setPhase({ step: "done", inserted, existing: Math.max(0, records - inserted), plan: s.plan, goals: s.goals });
  }

  if (phase.step === "pick") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground">
          Trae tus datos del Pulso anterior. En Pulso v1 ve a <b className="text-ink">Ajustes › Descargar copia (JSON)</b> y
          elige aquí ese archivo. Primero verás un resumen; no se importa nada hasta que confirmes.
        </p>
        <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
          Archivo de copia (JSON)
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => onFile(e.target.files?.[0])}
            className="min-h-12 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1.5 file:font-semibold file:text-ink"
          />
        </label>
        <FormMessage message={phase.error} />
      </div>
    );
  }

  if (phase.step === "done") {
    const parts = [
      `${nf.format(phase.inserted)} registros nuevos`,
      phase.existing ? `${nf.format(phase.existing)} ya estaban y no se han duplicado` : null,
    ].filter(Boolean);
    return (
      <div className="flex flex-col gap-3">
        <FormMessage ok message={`Importación terminada: ${parts.join("; ")}.`} />
        {phase.plan === "kept" ? (
          <p className="text-sm text-muted-foreground">
            Ya tenías un plan por comidas activo, así que lo hemos mantenido y no hemos importado el del archivo.
          </p>
        ) : null}
        <button type="button" className={ghost} onClick={() => reset()}>
          Importar otro archivo
        </button>
      </div>
    );
  }

  const { plan } = phase;
  const s = plan.summary;

  if (phase.step === "importing") {
    const pct = Math.round((phase.done / phase.total) * 100);
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <p className="font-semibold" id="import-progress-label">
          Importando… {pct} %
        </p>
        <div
          role="progressbar"
          aria-labelledby="import-progress-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-3 w-full overflow-hidden rounded-full bg-surface-2"
        >
          <div className="h-full rounded-full bg-food transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-sm text-muted-foreground">No cierres esta pantalla hasta que termine.</p>
      </div>
    );
  }

  const rows: [string, string][] = [
    ["Entrenos", nf.format(s.workouts)],
    ["Comidas registradas", s.foodEntries ? `${nf.format(s.foodEntries)} (${nf.format(s.foodDays)} días)` : "0"],
    ["Marcas de comidas (cumplida, no cumplida, ayuno)", nf.format(s.mealMarks)],
    ["Medidas corporales", nf.format(s.bodyMeasurements)],
    ["Actividades", nf.format(s.activities)],
    ["Rutinas", nf.format(s.routines)],
    ["Alimentos propios", nf.format(s.customFoods)],
    ["Ejercicios propios", nf.format(s.customExercises)],
    ["Plan por comidas", s.hasMealPlan ? "Sí" : "No"],
    ["Objetivos diarios", s.hasGoals ? "Sí" : "No"],
  ];

  return (
    <div className="flex flex-col gap-3">
      {phase.step === "review" ? (
        <p className="break-all text-sm text-muted-foreground">Archivo: {phase.fileName}</p>
      ) : null}
      <dl className="divide-y divide-line rounded-xl border border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex min-h-11 items-center justify-between gap-3 px-3.5 py-2">
            <dt>{k}</dt>
            <dd className="text-right font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
        {s.hasGoals ? <li>Tus objetivos diarios, descanso, campana y avisos se sustituirán por los del archivo.</li> : null}
        {s.hasMealPlan ? <li>El plan por comidas solo se importa si ahora no tienes ninguno activo.</li> : null}
        <li>Si importas el mismo archivo otra vez, no se duplicará nada.</li>
        {s.hadPin ? <li>El PIN del Pulso anterior no se importa: ahora entras con tu cuenta.</li> : null}
        {s.skipped ? <li>{nf.format(s.skipped)} registros incompletos o con valores imposibles no se importarán.</li> : null}
      </ul>
      {phase.step === "failed" ? <FormMessage message={phase.error} /> : null}
      <button
        type="button"
        className={primary}
        onClick={() =>
          phase.step === "failed" ? run(plan, phase.from, phase.inserted) : run(plan, 0, 0)
        }
      >
        {phase.step === "failed" ? "Reintentar" : "Importar"}
      </button>
      <button type="button" className={ghost} onClick={() => reset()}>
        Cancelar
      </button>
    </div>
  );
}
