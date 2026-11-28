"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { REST_OPTIONS, restLabel } from "@/lib/logic/training";
import { playBell, unlockAudio } from "../entrenar/_components/session-effects";
import { saveTrainingSettings } from "./actions";

const ghost =
  "inline-flex h-12 items-center justify-center rounded-xl border border-line px-4 text-base font-semibold hover:bg-surface-2 disabled:opacity-60";
const primary =
  "inline-flex h-12 items-center justify-center rounded-xl bg-gym px-4 text-base font-semibold text-on-accent hover:bg-gym/90 disabled:opacity-60";

/** Campana al terminar el descanso y descanso por defecto entre series. */
export function TrainingSettingsForm({ bell, restDefault }: { bell: boolean; restDefault: number }) {
  const [b, setB] = useState(bell);
  const [rest, setRest] = useState(restDefault);
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [pending, start] = useTransition();
  const options = (REST_OPTIONS as readonly number[]).includes(rest) ? REST_OPTIONS : [...REST_OPTIONS, rest].sort((x, y) => x - y);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(undefined);
        start(async () => {
          const r = await saveTrainingSettings({ bell: b, restDefault: rest });
          setMsg(r.ok ? { text: "Ajustes guardados.", ok: true } : { text: r.error, ok: false });
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        Descanso por defecto entre series
        <select
          className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink outline-none focus-visible:border-gym focus-visible:ring-3 focus-visible:ring-gym/25"
          value={rest}
          onChange={(e) => setRest(Number(e.target.value))}
        >
          {options.map((s) => (
            <option key={s} value={s}>
              {restLabel(s)}
            </option>
          ))}
        </select>
        <span className="text-sm font-normal text-muted-foreground">Se usa al añadir ejercicios a una rutina o a un entreno libre.</span>
      </label>
      <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
        <input type="checkbox" checked={b} onChange={(e) => setB(e.target.checked)} className="size-6 accent-gym" />
        Campana al terminar el descanso
      </label>
      <button
        type="button"
        className={ghost}
        onClick={() => {
          unlockAudio();
          playBell();
        }}
      >
        Probar campana
      </button>
      <FormMessage message={msg?.text} ok={msg?.ok} />
      <button type="submit" className={primary} disabled={pending}>
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
