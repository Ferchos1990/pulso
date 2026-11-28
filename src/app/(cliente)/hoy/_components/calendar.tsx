"use client";

import Link from "next/link";
import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { formatKm, sportOf } from "@/lib/logic/activity";
import { formatKeyLong, formatKeyMonth, startOfMonthKey } from "@/lib/logic/dates";
import { monthCounts, monthGrid, type DayActivity } from "@/lib/logic/reports";
import { formatDuration, formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";

const ghost =
  "flex h-12 w-full items-center justify-center rounded-xl border border-line bg-surface px-4 text-base font-semibold hover:bg-surface-2";

/** Calendario mensual con puntos azules (gimnasio) y turquesa (otras actividades) y detalle de cada día. */
export function MonthCalendar({ month, today, days }: { month: string; today: string; days: Record<string, DayActivity> }) {
  const [open, setOpen] = useState<string | null>(null);
  const grid = monthGrid(month);
  const counts = monthCounts(grid, days);
  const isCurrent = grid.month === startOfMonthKey(today);
  const param = (m: string) => m.slice(0, 7);
  const detail = open ? days[open] : undefined;
  const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

  return (
    <section aria-label="Calendario" className="rounded-[18px] border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <Link
          href={`/hoy?mes=${param(startOfMonthKey(grid.month, -1))}`}
          scroll={false}
          aria-label="Mes anterior"
          className="grid size-11 place-items-center rounded-full border border-line text-2xl"
        >
          ‹
        </Link>
        <b className="text-lg">{cap(formatKeyMonth(grid.month))}</b>
        {isCurrent ? (
          <span aria-hidden className="grid size-11 place-items-center text-2xl opacity-30">
            ›
          </span>
        ) : (
          <Link
            href={`/hoy?mes=${param(startOfMonthKey(grid.month, 1))}`}
            scroll={false}
            aria-label="Mes siguiente"
            className="grid size-11 place-items-center rounded-full border border-line text-2xl"
          >
            ›
          </Link>
        )}
      </div>
      <div className="mt-3 grid grid-cols-7 text-center text-sm font-semibold text-muted-foreground" aria-hidden>
        {"LMXJVSD".split("").map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: grid.leading }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {grid.days.map((k) => {
          const e = days[k];
          const gym = !!e?.workouts.length;
          const act = !!e?.activities.length;
          const future = k > today;
          return (
            <button
              key={k}
              type="button"
              disabled={future}
              onClick={() => setOpen(k)}
              aria-label={`${formatKeyLong(k)}${gym || act ? ", con actividad" : ""}`}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center rounded-xl text-[15px] tabular-nums hover:bg-surface-2 disabled:opacity-35",
                (gym || act) && "bg-surface-2 font-semibold",
                k === today && "ring-2 ring-ink",
              )}
            >
              {Number(k.slice(8))}
              <span className="flex h-2 gap-0.5" aria-hidden>
                {gym ? <i className="size-1.5 rounded-full bg-gym" /> : null}
                {act ? <i className="size-1.5 rounded-full bg-move" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>
          <b className="text-lg text-ink tabular-nums">{counts.activeDays}</b> días activos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full bg-gym" aria-hidden />
          {counts.gym} gimnasio
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full bg-move" aria-hidden />
          {counts.other} otras actividades
        </span>
      </div>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? cap(formatKeyLong(open)) : ""}>
        {open ? (
          <div className="flex flex-col gap-3">
            {detail && (detail.workouts.length || detail.activities.length) ? (
              <ul className="divide-y divide-line overflow-hidden rounded-[14px] border border-line">
                {detail.workouts.map((w) => (
                  <li key={w.id}>
                    <Link href={`/entrenar/historial/${w.id}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 hover:bg-surface-2">
                      <i aria-hidden className="size-2.5 shrink-0 rounded-full bg-gym" />
                      <span className="flex flex-col">
                        <span className="font-semibold">{w.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {formatDuration(w.durationSeconds)} · {formatFixed(w.volume)} kg movidos
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
                {detail.activities.map((a) => (
                  <li key={a.id}>
                    <Link href={`/actividad/${a.id}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 hover:bg-surface-2">
                      <i aria-hidden className="size-2.5 shrink-0 rounded-full bg-move" />
                      <span className="flex flex-col">
                        <span className="font-semibold">{sportOf(a.sport).name}</span>
                        <span className="text-sm text-muted-foreground">
                          {formatDuration(a.durationSeconds)}
                          {a.distanceM ? ` · ${formatKm(a.distanceM)} km` : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-[14px] border border-line px-3.5 py-3 text-muted-foreground">Día de descanso.</p>
            )}
            <Link href={`/entrenar?pasado=${open}`} className={ghost}>
              Añadir entreno de gimnasio este día
            </Link>
            <Link href={`/actividad?registrar=${open}`} className={ghost}>
              Añadir otra actividad este día
            </Link>
          </div>
        ) : null}
      </Sheet>
    </section>
  );
}
