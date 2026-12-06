"use client";

import { useCallback, useSyncExternalStore } from "react";
import { measureInfo, type BodyEntry } from "@/lib/logic/body";
import {
  changesSince,
  DEFAULT_SINCE,
  parseSinceChoice,
  SINCE_LABEL,
  SINCE_PRESETS,
  serializeSinceChoice,
  type SinceChoice,
} from "@/lib/logic/body-since";
import { formatKeyLong, formatKeyShort } from "@/lib/logic/dates";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { chipClass, inputClass, panelClass } from "./ui";

/**
 * Última elección de «Desde», guardada en este dispositivo (localStorage). Solo guarda la
 * preferencia («3months», «date:2026-11-01»…), nunca datos de salud (CLAUDE.md, regla 7).
 */
const EVENT = "pulso:since-change";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useSinceChoice(key: string): [SinceChoice, (c: SinceChoice) => void] {
  const subscribe = useCallback((cb: () => void) => {
    window.addEventListener(EVENT, cb);
    window.addEventListener("storage", cb);
    return () => {
      window.removeEventListener(EVENT, cb);
      window.removeEventListener("storage", cb);
    };
  }, []);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const set = useCallback(
    (c: SinceChoice) => {
      try {
        localStorage.setItem(key, serializeSinceChoice(c));
      } catch {
        // Sin almacenamiento (modo privado): la elección dura lo que la pantalla.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [raw ? parseSinceChoice(raw) : DEFAULT_SINCE, set];
}

const signed = (v: number, dec = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatFixed(Math.abs(v), dec)}`;

/** Selector «Desde» con accesos rápidos y la variación de las medidas principales en el rango. */
export function SinceBar({
  choice,
  onChange,
  from,
  proDate,
  entries,
  today,
}: {
  choice: SinceChoice;
  onChange: (c: SinceChoice) => void;
  /** Primer día aplicado (null = todo). */
  from: string | null;
  /** Fecha de la última medición del entrenador (null si no hay). */
  proDate: string | null;
  /** Registros ya filtrados. */
  entries: BodyEntry[];
  today: string;
}) {
  const changes = changesSince(entries);
  return (
    <section aria-labelledby="desde-title" className={cn(panelClass, "mt-3")}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-[15px] font-semibold">
          <span id="desde-title">Desde</span>
          <input
            type="date"
            className={cn(inputClass, "w-44")}
            max={today}
            value={from ?? ""}
            onChange={(e) => onChange(e.target.value ? { kind: "date", date: e.target.value } : { kind: "all" })}
          />
        </label>
        <p className="min-h-11 grow pb-3 text-sm text-muted-foreground">
          {from ? `Gráficos, tabla, variaciones y Excel desde el ${formatKeyLong(from)}.` : "Se muestra todo el histórico."}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Accesos rápidos de fecha">
        {SINCE_PRESETS.map((p) => {
          const disabled = p === "pro" && !proDate;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={choice.kind === p}
              disabled={disabled}
              title={disabled ? "Aún no hay mediciones registradas por un profesional" : undefined}
              onClick={() => onChange({ kind: p })}
              className={cn(chipClass, "text-sm", choice.kind === p && "border-body bg-body text-on-accent hover:bg-body")}
            >
              {SINCE_LABEL[p]}
              {p === "pro" && proDate ? ` (${formatKeyShort(proDate)})` : ""}
            </button>
          );
        })}
      </div>
      {changes.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Variación en el periodo elegido">
          {changes.map((c) => {
            const info = measureInfo(c.key)!;
            return (
              <li key={c.key} className="flex flex-col rounded-[14px] bg-surface-2 px-3 py-2">
                <span className="text-sm text-muted-foreground">{c.key === "sum" ? "Σ pliegues" : info.label}</span>
                <b className="text-lg tabular-nums">
                  {signed(c.change)} {info.unit}
                </b>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatFixed(c.first.value, 1)} → {formatFixed(c.last.value, 1)} · desde {formatKeyShort(c.first.date)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Hacen falta al menos dos registros en el periodo para ver variaciones.</p>
      )}
    </section>
  );
}
