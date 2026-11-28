"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { isoToMadrid } from "@/lib/logic/dates";
import { newKey, type WorkoutDraft } from "@/lib/logic/session";
import { cn } from "@/lib/utils";
import { deleteWorkout } from "../actions";
import type { WorkoutDetail } from "../data";
import { saveDraft, useDraft } from "./draft-store";
import { ghostBtn, primaryBtn } from "./ui";

/** Editar (abre la sesión en modo edición) y borrar un entreno guardado. */
export function WorkoutActions({ userId, workout }: { userId: string; workout: WorkoutDetail }) {
  const router = useRouter();
  const draft = useDraft(userId);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function edit() {
    if (draft) {
      setError("Termina o descarta primero el entreno en curso.");
      return;
    }
    const { date, time } = isoToMadrid(workout.startedAt);
    const next: WorkoutDraft = {
      v: 1,
      sid: newKey(),
      name: workout.name,
      routineId: workout.routineId,
      startedAt: Date.now(),
      editId: workout.id,
      past: { date, time, minutes: String(Math.max(1, Math.round(workout.durationSeconds / 60))) },
      exercises: workout.exercises.map((e) => ({
        key: newKey(),
        exerciseId: e.exerciseId,
        name: e.name,
        target: e.target,
        restSeconds: e.restSeconds,
        superset: null,
        note: null,
        alternative: null,
        tip: null,
        sets: e.sets.map((s) => ({
          kg: String(s.kg).replace(".", ","),
          reps: String(s.reps),
          rpe: s.rpe ? String(s.rpe).replace(".", ",") : "",
          done: true,
          prev: null,
        })),
      })),
    };
    saveDraft(userId, next);
    router.push("/entrenar/sesion");
  }

  function remove() {
    startTransition(async () => {
      const res = await deleteWorkout(workout.id);
      if (!res.ok) {
        setConfirm(false);
        setError(res.error);
        return;
      }
      router.replace("/entrenar");
      router.refresh();
    });
  }

  return (
    <div className="mt-5 flex flex-col gap-2.5">
      <FormMessage message={error} />
      <Button type="button" className={cn(primaryBtn, "w-full")} onClick={edit}>
        Editar entreno
      </Button>
      <Button type="button" variant="destructive" className={cn(ghostBtn, "w-full")} onClick={() => setConfirm(true)}>
        Borrar entreno
      </Button>
      <ConfirmSheet
        open={confirm}
        title="¿Borrar este entreno?"
        description="Se borrarán todas sus series. No se puede deshacer."
        confirmLabel="Borrar entreno"
        pending={pending}
        onConfirm={remove}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}
