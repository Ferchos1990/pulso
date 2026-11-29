"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import { cn } from "@/lib/utils";
import { deleteActivity, saveActivityNotes } from "../actions";
import type { ActivityView } from "../data";
import { ManualActivitySheet } from "./manual-activity";
import { ghostBtn, inputClass, labelClass, primaryBtn } from "./ui";

/** Notas, editar y borrar una actividad (detalle). */
export function ActivityActions({ activity }: { activity: ActivityView }) {
  const router = useRouter();
  const [notes, setNotes] = useState(activity.notes);
  // Si las notas cambian en el servidor (p. ej. desde «Editar»), se muestran las nuevas.
  const [seenNotes, setSeenNotes] = useState(activity.notes);
  if (activity.notes !== seenNotes) {
    setSeenNotes(activity.notes);
    setNotes(activity.notes);
  }
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  function saveNotes(e: React.FormEvent) {
    e.preventDefault();
    setMsg(undefined);
    startTransition(async () => {
      const r = await saveActivityNotes({ id: activity.id, notes });
      setMsg(
        r.ok
          ? { text: "Notas guardadas.", ok: true }
          : { text: r.error, ok: false },
      );
      if (r.ok) router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const r = await deleteActivity(activity.id);
      setConfirm(false);
      if (!r.ok) return setMsg({ text: r.error, ok: false });
      router.replace("/actividad");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={saveNotes} className="flex flex-col gap-3">
        <label className={labelClass}>
          Notas
          <textarea
            className={cn(inputClass, "h-24 py-2")}
            maxLength={1000}
            placeholder="Cómo fue, condiciones, material…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <FormMessage message={msg?.text} ok={msg?.ok} />
        <button type="submit" className={primaryBtn} disabled={pending}>
          Guardar notas
        </button>
      </form>
      <button type="button" className={ghostBtn} onClick={() => setEdit(true)}>
        Editar fecha, duración y distancia
      </button>
      <button
        type="button"
        className={cn(ghostBtn, "text-warn")}
        onClick={() => setConfirm(true)}
        disabled={pending}
      >
        Borrar actividad
      </button>
      <ManualActivitySheet
        open={edit}
        onClose={() => setEdit(false)}
        activity={{ ...activity, notes }}
      />
      <ConfirmSheet
        open={confirm}
        title="¿Borrar esta actividad?"
        description="Se borrarán también el recorrido y las notas. No se puede deshacer."
        confirmLabel="Borrar actividad"
        pending={pending}
        onCancel={() => setConfirm(false)}
        onConfirm={remove}
      />
    </div>
  );
}
