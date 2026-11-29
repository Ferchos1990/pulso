"use client";

import { useMemo, useState } from "react";
import { ExcelButton } from "@/components/excel-button";
import type { BodyEntry, MeasureKey } from "@/lib/logic/body";
import { BODY_TABLE_SHORT, bodyTableRows, bodyTableSheet, usedColumns, type BodyTableMode } from "@/lib/logic/body-table";
import { formatFixed } from "@/lib/logic/training";
import { chipClass, panelClass } from "./ui";

const PAGE = 60;

/** Medidas en las que bajar suele ser el objetivo (verde al bajar, rojo al subir). */
const LOWER_IS_BETTER = new Set<MeasureKey>([
  "weight",
  "fat",
  "waist",
  "hip",
  "sum",
  "subscapular",
  "biceps",
  "triceps",
  "supraspinale",
  "iliac_crest",
  "abdominal",
  "front_thigh",
  "medial_calf",
]);

function Diff({ k, v }: { k: MeasureKey; v: number | undefined }) {
  if (v == null) return null;
  if (v === 0) return <span className="block text-xs text-muted-foreground">=</span>;
  const color = LOWER_IS_BETTER.has(k) ? (v < 0 ? "var(--food)" : "var(--warn)") : "var(--muted-ink)";
  return (
    <span className="block text-xs font-semibold" style={{ color }}>
      {v > 0 ? "▲ +" : "▼ −"}
      {formatFixed(Math.abs(v), 1)}
    </span>
  );
}

/**
 * Histórico en tabla tipo hoja de cálculo: una fila por registro (o por mes, con la media) y una
 * columna por medida. La fecha queda fija al desplazar en horizontal. Tocar una fila de
 * registro la abre para editarla.
 */
export function BodyTable({
  entries,
  onEdit,
  canEdit,
  filename,
}: {
  entries: BodyEntry[];
  onEdit: (e: BodyEntry) => void;
  canEdit: (e: BodyEntry) => boolean;
  filename: string;
}) {
  const [mode, setMode] = useState<BodyTableMode>("entry");
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => bodyTableRows(entries, mode), [entries, mode]);
  const cols = useMemo(() => usedColumns(rows), [rows]);
  const shown = rows.slice(0, limit);

  if (!entries.length) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Agrupar la tabla">
          {(
            [
              ["entry", "Por registro"],
              ["month", "Por mes"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} className={chipClass} onClick={() => setMode(k)}>
              {l}
            </button>
          ))}
        </div>
        <ExcelButton
          filename={filename}
          sheets={() => [
            { name: "Por registro", rows: bodyTableSheet(bodyTableRows(entries, "entry"), "entry") },
            { name: "Por mes", rows: bodyTableSheet(bodyTableRows(entries, "month"), "month") },
          ]}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        {mode === "entry" ? "Toca un registro para editarlo. " : "Media de cada mes. "}
        Desliza a los lados para ver todas las medidas. Debajo de cada valor, la diferencia con la fila anterior.
      </p>
      {rows.length ? (
        <div className="overflow-x-auto overscroll-x-contain rounded-[18px] border border-line bg-surface">
          <table className="border-separate border-spacing-0 text-left text-[15px]">
            <caption className="sr-only">
              Histórico de peso y medidas {mode === "entry" ? "por registro" : "por mes (medias)"}
            </caption>
            <thead className="text-sm text-muted-foreground">
              <tr>
                <th scope="col" className="sticky left-0 z-10 border-r border-b border-line bg-surface px-3 py-2 font-semibold">
                  {mode === "entry" ? "Fecha" : "Mes"}
                </th>
                {cols.map((c) => (
                  <th key={c.key} scope="col" className="border-b border-line px-3 py-2 text-right font-semibold whitespace-nowrap">
                    {BODY_TABLE_SHORT[c.key] ?? c.label}
                    <span className="block text-xs font-normal">{c.unit}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const editable = !!r.entry && canEdit(r.entry);
                return (
                  <tr
                    key={r.key}
                    className={editable ? "group cursor-pointer" : undefined}
                    onClick={editable ? () => onEdit(r.entry!) : undefined}
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-b border-line bg-surface px-3 py-2 font-semibold whitespace-nowrap group-hover:bg-surface-2"
                    >
                      {editable ? (
                        <button
                          type="button"
                          className="min-h-11 text-left font-semibold text-body underline-offset-4 hover:underline"
                          aria-label={`Editar el registro del ${r.label}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onEdit(r.entry!);
                          }}
                        >
                          {r.label}
                        </button>
                      ) : (
                        <span className="flex min-h-11 flex-col justify-center">
                          {r.label}
                          {r.entry?.byPro ? <span className="text-xs font-normal text-body">en consulta</span> : null}
                          {mode === "month" ? (
                            <span className="text-xs font-normal text-muted-foreground">
                              {r.count} {r.count === 1 ? "registro" : "registros"}
                            </span>
                          ) : null}
                        </span>
                      )}
                    </th>
                    {cols.map((c) => (
                      <td key={c.key} className="border-b border-line px-3 py-2 text-right tabular-nums whitespace-nowrap group-hover:bg-surface-2">
                        {r.values[c.key] != null ? formatFixed(r.values[c.key]!, 1) : <span className="text-muted-foreground">–</span>}
                        <Diff k={c.key} v={r.diffs[c.key]} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={panelClass}>Aún no hay registros.</p>
      )}
      {rows.length > limit ? (
        <button type="button" className="flex h-12 items-center justify-center rounded-xl border border-line bg-surface font-semibold" onClick={() => setLimit((l) => l + PAGE)}>
          Ver más
        </button>
      ) : null}
    </div>
  );
}
