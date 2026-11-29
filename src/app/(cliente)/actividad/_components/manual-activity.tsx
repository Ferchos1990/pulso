"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import { SPORTS, type SportId } from "@/lib/logic/activity";
import { isoToMadrid, madridToday } from "@/lib/logic/dates";
import { formatFixed, parseDecimal } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { saveManualActivity } from "../actions";
import type { ActivityView } from "../data";
import { inputClass, labelClass, primaryBtn } from "./ui";

/** Registrar una actividad sin GPS o de un día pasado, o editar fecha, duración y distancia. */
export function ManualActivitySheet({
  open,
  onClose,
  activity,
  defaultSport,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  activity?: ActivityView | null;
  defaultSport?: SportId;
  defaultDate?: string;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={activity ? "Editar actividad" : "Registrar actividad"}
    >
      {open ? (
        <ManualForm
          activity={activity ?? null}
          defaultSport={defaultSport}
          defaultDate={defaultDate}
          onDone={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function ManualForm({
  activity,
  defaultSport,
  defaultDate,
  onDone,
}: {
  activity: ActivityView | null;
  defaultSport?: SportId;
  defaultDate?: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const now = isoToMadrid(activity?.startedAt ?? new Date());
  const [v, setV] = useState({
    sport: (activity?.sport as SportId) ?? defaultSport ?? "run",
    date: activity ? now.date : (defaultDate ?? madridToday()),
    time: activity
      ? now.time
      : defaultDate && defaultDate !== madridToday()
        ? "18:00"
        : now.time,
    minutes: activity ? formatFixed(activity.durationSeconds / 60) : "",
    km: activity?.distanceM ? formatFixed(activity.distanceM / 1000, 2) : "",
    notes: activity?.notes ?? "",
  });
  const set =
    (k: keyof typeof v) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      setV((p) => ({ ...p, [k]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const r = await saveManualActivity({
        id: activity?.id ?? null,
        sport: v.sport,
        date: v.date,
        time: v.time,
        minutes: parseDecimal(v.minutes),
        km: parseDecimal(v.km),
        notes: v.notes,
      });
      if (!r.ok) return setError(r.error);
      onDone();
      if (activity) router.refresh();
      else router.push(`/actividad/${r.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      {!activity ? (
        <p className="-mt-2 text-[15px] text-muted-foreground">
          Sin GPS o de un día anterior.
        </p>
      ) : null}
      <label className={labelClass}>
        Deporte
        <select className={inputClass} value={v.sport} onChange={set("sport")}>
          {SPORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[1.4fr_1fr] gap-3">
        <label className={labelClass}>
          Fecha
          <input
            type="date"
            className={inputClass}
            max={madridToday()}
            value={v.date}
            onChange={set("date")}
          />
        </label>
        <label className={labelClass}>
          Hora
          <input
            type="time"
            className={inputClass}
            value={v.time}
            onChange={set("time")}
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelClass}>
          Duración (min)
          <input
            inputMode="decimal"
            placeholder="60"
            className={inputClass}
            value={v.minutes}
            onChange={set("minutes")}
          />
        </label>
        <label className={labelClass}>
          Distancia (km)
          <input
            inputMode="decimal"
            placeholder="Opcional"
            className={inputClass}
            value={v.km}
            onChange={set("km")}
          />
        </label>
      </div>
      <label className={labelClass}>
        Notas
        <textarea
          className={cn(inputClass, "h-24 py-2.5")}
          maxLength={1000}
          value={v.notes}
          onChange={set("notes")}
        />
      </label>
      {activity && activity.track.length > 1 ? (
        <p className="text-sm text-muted-foreground">
          Si cambias la distancia, el recorrido grabado se mantiene.
        </p>
      ) : null}
      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending}>
        {pending
          ? "Guardando…"
          : activity
            ? "Guardar cambios"
            : "Guardar actividad"}
      </button>
    </form>
  );
}
