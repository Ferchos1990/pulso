"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { formatKm, SPORTS, sportOf, type SportId } from "@/lib/logic/activity";
import { formatDayLong } from "@/lib/logic/dates";
import { importTrackText, isDuplicateActivity, TRACK_IMPORT_ERROR, type ImportedTrack } from "@/lib/logic/track-import";
import { formatDuration, formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { checkImportDuplicates, saveImportedActivity } from "../actions";
import { RouteThumb } from "./route-thumb";
import { chipClass, ghostBtn, panelClass, primaryBtn } from "./ui";

/** 20 MB: un GPX de varias horas a un punto por segundo ocupa unos pocos MB. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;

type Item = {
  key: string;
  file: string;
  /** Actividad leída, o el motivo por el que no se puede importar. */
  data: ImportedTrack | null;
  error: string | null;
  /** Ya guardada en Pulso o repetida en esta misma selección. */
  duplicate: "saved" | "batch" | null;
  include: boolean;
  status: "idle" | "saving" | "saved" | "failed";
  savedId?: string;
  saveError?: string;
};

/**
 * Elegir uno o varios archivos GPX/TCX (desde Archivos del iPhone), revisar el resumen y guardar.
 * Los archivos se leen en el dispositivo; solo se envía al servidor el recorrido ya filtrado.
 */
export function TrackImporter() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sport, setSport] = useState<SportId>("run");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string>();
  const [reading, startReading] = useTransition();
  const [saving, setSaving] = useState(false);

  async function readFiles(files: File[]) {
    setError(undefined);
    const list: Item[] = [];
    for (const [i, f] of files.entries()) {
      const base = { key: `${f.name}-${f.size}-${i}`, file: f.name, duplicate: null, include: false, status: "idle" as const };
      if (f.size > MAX_FILE_BYTES) {
        list.push({ ...base, data: null, error: "El archivo es demasiado grande (más de 20 MB)." });
        continue;
      }
      let text: string;
      try {
        text = await f.text();
      } catch {
        list.push({ ...base, data: null, error: "No hemos podido leer el archivo." });
        continue;
      }
      const r = importTrackText(text);
      if ("error" in r) list.push({ ...base, data: null, error: TRACK_IMPORT_ERROR[r.error] });
      else {
        // Repetido dentro de la misma selección (el mismo archivo elegido dos veces).
        const twin = list.some((x) => x.data && isDuplicateActivity(x.data, r));
        list.push({ ...base, data: r, error: null, duplicate: twin ? "batch" : null, include: !twin });
      }
    }
    // Deporte: el que indique el primer archivo que lo diga (se puede cambiar).
    const guessed = list.find((x) => x.data?.sport)?.data?.sport;
    if (guessed) setSport(guessed);

    const valid = list.filter((x) => x.data);
    if (valid.length) {
      const r = await checkImportDuplicates(valid.map((x) => ({ startedAt: x.data!.startedAt, durationSeconds: x.data!.durationSeconds })));
      if (!r.ok) setError(r.error);
      else
        valid.forEach((x, i) => {
          if (r.duplicates[i]) {
            x.duplicate = "saved";
            x.include = false;
          }
        });
    }
    setItems(list);
  }

  async function saveAll() {
    setSaving(true);
    setError(undefined);
    const todo = items.filter((x) => x.include && x.data && x.status !== "saved");
    let lastId: string | undefined;
    let ok = 0;
    for (const it of todo) {
      setItems((l) => l.map((x) => (x.key === it.key ? { ...x, status: "saving" } : x)));
      const d = it.data!;
      const r = await saveImportedActivity({
        sport,
        startedAt: d.startedAt,
        durationSeconds: d.durationSeconds,
        track: d.track,
        elevationGainM: d.elevationGainM,
        notes: d.name ? `Importada: ${d.name}`.slice(0, 1000) : "",
      });
      setItems((l) =>
        l.map((x) =>
          x.key === it.key
            ? r.ok
              ? { ...x, status: "saved", savedId: r.id, include: false }
              : { ...x, status: "failed", saveError: r.error }
            : x,
        ),
      );
      if (r.ok) {
        ok++;
        lastId = r.id;
      }
    }
    setSaving(false);
    if (ok === todo.length && ok === 1 && lastId) router.push(`/actividad/${lastId}?nueva=1`);
    else if (ok === todo.length && ok > 1) router.push("/actividad");
  }

  const selected = items.filter((x) => x.include && x.data && x.status !== "saved").length;

  return (
    <div className="flex flex-col gap-3">
      <section className={cn(panelClass, "flex flex-col gap-3")} aria-labelledby="import-help">
        <h2 id="import-help" className="font-heading text-xl font-bold">
          Cómo hacerlo
        </h2>
        <p className="text-[15px]">
          Graba con una app como Open GPX Tracker o Strava con la pantalla bloqueada, exporta el GPX y súbelo aquí.
        </p>
        <p className="text-sm text-muted-foreground">
          Pulso lee la fecha, la duración, la distancia, el recorrido y el desnivel, y aplica los mismos filtros de GPS que
          cuando grabas aquí. El archivo se lee en tu teléfono.
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="sr-only"
          id="track-files"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) startReading(() => readFiles(files));
          }}
        />
        <label htmlFor="track-files" className={cn(primaryBtn, "cursor-pointer", reading && "pointer-events-none opacity-60")}>
          {reading ? "Leyendo…" : items.length ? "Elegir otros archivos" : "Elegir archivos GPX o TCX"}
        </label>
      </section>

      {items.length ? (
        <>
          <section className={cn(panelClass, "flex flex-col gap-2")} aria-labelledby="import-sport">
            <h2 id="import-sport" className="font-semibold">
              Deporte
            </h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Deporte">
              {SPORTS.map((s) => (
                <button key={s.id} type="button" aria-pressed={sport === s.id} className={chipClass} onClick={() => setSport(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          </section>

          <h2 className="mt-2 font-heading text-xl font-bold">Resumen antes de guardar</h2>
          <ul className="flex flex-col gap-2">
            {items.map((x) => (
              <li key={x.key} className={cn(panelClass, "flex gap-3 p-3")}>
                {x.data ? <RouteThumb points={x.data.track} size={72} /> : null}
                <div className="flex min-w-0 grow flex-col gap-1">
                  <span className="truncate text-sm text-muted-foreground">{x.file}</span>
                  {x.data ? (
                    <>
                      <b className="first-letter:uppercase">{formatDayLong(x.data.startedAt)}</b>
                      <span className="text-[15px] tabular-nums">
                        {formatKm(x.data.distanceM)} km · {formatDuration(x.data.durationSeconds)}
                        {x.data.elevationGainM != null ? ` · +${formatFixed(x.data.elevationGainM)} m` : ""}
                      </span>
                      {x.status === "saved" ? (
                        <span className="text-sm font-semibold text-move">✓ Guardada como {sportOf(sport).name.toLowerCase()}</span>
                      ) : x.status === "failed" ? (
                        <span className="text-sm text-warn">{x.saveError}</span>
                      ) : x.duplicate ? (
                        <span className="text-sm text-warn">
                          {x.duplicate === "saved"
                            ? "Ya tienes esta actividad en Pulso (misma hora de inicio y duración parecida): no se importa"
                            : "Repetida en esta selección: no se importa"}
                        </span>
                      ) : null}
                      {x.status !== "saved" && !x.duplicate ? (
                        <label className="flex min-h-11 items-center gap-2 text-[15px]">
                          <input
                            type="checkbox"
                            className="size-5 accent-move"
                            checked={x.include}
                            disabled={saving}
                            onChange={(e) => setItems((l) => l.map((y) => (y.key === x.key ? { ...y, include: e.target.checked } : y)))}
                          />
                          Importar
                        </label>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-[15px] text-warn">{x.error}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <FormMessage message={error} />
          <button type="button" className={primaryBtn} disabled={!selected || saving} onClick={saveAll}>
            {saving
              ? "Guardando…"
              : selected === 1
                ? `Guardar 1 actividad de ${sportOf(sport).name.toLowerCase()}`
                : `Guardar ${selected} actividades de ${sportOf(sport).name.toLowerCase()}`}
          </button>
          <button type="button" className={ghostBtn} disabled={saving} onClick={() => setItems([])}>
            Empezar de nuevo
          </button>
        </>
      ) : (
        <FormMessage message={error} />
      )}
    </div>
  );
}
