"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { moveItem, newKey } from "@/lib/logic/session";
import { restLabel, restOptionsFor } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { deleteRoutine, saveRoutine, type ActionResult } from "../actions";
import type { CatalogExercise, RoutineView } from "../data";
import { ExercisePicker } from "./exercise-picker";
import { ghostBtn, inputClass, labelClass, panelClass, primaryBtn } from "./ui";

type EditItem = {
  key: string;
  exerciseId: string;
  name: string;
  sets: string;
  reps: string;
  restSeconds: number;
  superset: string;
  note: string;
  alternative: string;
};

type EditorProps = {
  routine: RoutineView | null;
  catalog: CatalogExercise[];
  defaultRest: number;
  /** Acciones alternativas (panel profesional: rutinas de un cliente o plantillas). */
  saveAction?: (input: unknown) => Promise<ActionResult<{ id: string }>>;
  deleteAction?: (id: string) => Promise<ActionResult>;
  /** Adónde volver al guardar o borrar (por defecto, /entrenar). */
  doneHref?: string;
  /** Texto de la confirmación de borrado. */
  deleteDescription?: string;
};

/**
 * Editor de rutinas: ejercicios en orden, series, reps, descanso, superserie, nota y alternativa.
 * Se reinicia en cada navegación nueva (bfcacheId) para no mostrar cambios a medias de otra visita.
 */
export function RoutineEditor(props: EditorProps) {
  const { bfcacheId } = useRouter();
  return <Editor key={`${bfcacheId}-${props.routine?.id ?? "nueva"}`} {...props} />;
}

function Editor({
  routine,
  catalog,
  defaultRest,
  saveAction = saveRoutine,
  deleteAction = deleteRoutine,
  doneHref = "/entrenar",
  deleteDescription = "Tu historial de entrenos no se toca.",
}: EditorProps) {
  const router = useRouter();
  const [name, setName] = useState(routine?.name ?? "");
  const [items, setItems] = useState<EditItem[]>(
    (routine?.items ?? []).map((i) => ({
      key: newKey(),
      exerciseId: i.exerciseId,
      name: i.name,
      sets: String(i.sets),
      reps: i.reps,
      restSeconds: i.restSeconds,
      superset: i.superset ?? "",
      note: i.note ?? "",
      alternative: i.alternative ?? "",
    })),
  );
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function update(key: string, patch: Partial<EditItem>) {
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }
  function move(index: number, dir: -1 | 1) {
    setItems((list) => moveItem(list, index, dir));
  }

  function save() {
    setError(undefined);
    startTransition(async () => {
      const res = await saveAction({
        id: routine?.id,
        name,
        items: items.map((it) => ({
          exerciseId: it.exerciseId,
          sets: it.sets,
          reps: it.reps,
          restSeconds: it.restSeconds,
          superset: it.superset,
          note: it.note,
          alternative: it.alternative,
        })),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(doneHref);
      router.refresh();
    });
  }

  function remove() {
    if (!routine) return;
    startTransition(async () => {
      const res = await deleteAction(routine.id);
      if (!res.ok) {
        setConfirmDelete(false);
        setError(res.error);
        return;
      }
      router.push(doneHref);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <label className={labelClass}>
        Nombre
        <input
          className={inputClass}
          value={name}
          maxLength={80}
          placeholder="Por ejemplo, Fullbody A"
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <ol className="flex flex-col gap-3">
        {items.map((it, i) => (
          <li key={it.key} className={cn(panelClass, "p-3", it.superset && "border-l-4 border-l-gym")}>
            <div className="flex items-start gap-1">
              <div className="min-w-0 grow pt-2.5">
                {it.superset ? (
                  <div className="text-xs font-bold tracking-wide text-gym uppercase">Superserie {it.superset}</div>
                ) : null}
                <b className="block leading-snug">
                  {i + 1}. {it.name}
                </b>
              </div>
              <IconBtn label={`Subir ${it.name}`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp />
              </IconBtn>
              <IconBtn label={`Bajar ${it.name}`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown />
              </IconBtn>
              <IconBtn
                label={`Quitar ${it.name}`}
                onClick={() => setItems((list) => list.filter((x) => x.key !== it.key))}
              >
                <X />
              </IconBtn>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <label className={labelClass}>
                Series
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={it.sets}
                  onChange={(e) => update(it.key, { sets: e.target.value.replace(/\D/g, "").slice(0, 2) })}
                />
              </label>
              <label className={labelClass}>
                Reps
                <input
                  className={inputClass}
                  value={it.reps}
                  maxLength={20}
                  placeholder="8-12"
                  onChange={(e) => update(it.key, { reps: e.target.value })}
                />
              </label>
              <label className={labelClass}>
                Descanso
                <select
                  className={cn(inputClass, "px-2")}
                  value={it.restSeconds}
                  onChange={(e) => update(it.key, { restSeconds: Number(e.target.value) })}
                >
                  {restOptionsFor(it.restSeconds).map((s) => (
                    <option key={s} value={s}>
                      {restLabel(s)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-2 grid grid-cols-[88px_1fr] gap-2">
              <label className={labelClass}>
                Superserie
                <input
                  className={inputClass}
                  value={it.superset}
                  maxLength={10}
                  placeholder="1"
                  aria-describedby="superset-hint"
                  onChange={(e) => update(it.key, { superset: e.target.value })}
                />
              </label>
              <label className={labelClass}>
                Alternativa
                <input
                  className={inputClass}
                  value={it.alternative}
                  maxLength={120}
                  placeholder="Si la máquina está ocupada…"
                  onChange={(e) => update(it.key, { alternative: e.target.value })}
                />
              </label>
            </div>
            <label className={cn(labelClass, "mt-2")}>
              Nota
              <input
                className={inputClass}
                value={it.note}
                maxLength={300}
                placeholder="Técnica, tempo, RPE objetivo…"
                onChange={(e) => update(it.key, { note: e.target.value })}
              />
            </label>
          </li>
        ))}
      </ol>
      {items.length === 0 ? (
        <p className={cn(panelClass, "text-muted-foreground")}>Añade los ejercicios de la rutina.</p>
      ) : (
        <p id="superset-hint" className="text-sm text-muted-foreground">
          Superserie: pon la misma etiqueta (por ejemplo, «1») en ejercicios seguidos. Si el primero está «Sin
          descanso», al marcar una serie la app te avisa de pasar al siguiente.
        </p>
      )}

      <Button type="button" variant="outline" className={cn(ghostBtn, "w-full")} onClick={() => setPicker(true)}>
        Añadir ejercicio
      </Button>

      <FormMessage message={error} />

      <Button type="button" className={cn(primaryBtn, "w-full")} disabled={pending} onClick={save}>
        {pending ? "Guardando…" : "Guardar rutina"}
      </Button>
      {routine ? (
        <Button
          type="button"
          variant="destructive"
          className={cn(ghostBtn, "w-full")}
          disabled={pending}
          onClick={() => setConfirmDelete(true)}
        >
          Borrar rutina
        </Button>
      ) : null}

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        catalog={catalog}
        onPick={(e) =>
          setItems((list) => [
            ...list,
            {
              key: newKey(),
              exerciseId: e.id,
              name: e.name,
              sets: "3",
              reps: "8-12",
              restSeconds: defaultRest,
              superset: "",
              note: "",
              alternative: "",
            },
          ])
        }
      />
      <ConfirmSheet
        open={confirmDelete}
        title="¿Borrar la rutina?"
        description={deleteDescription}
        confirmLabel="Borrar rutina"
        pending={pending}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-surface-2 disabled:opacity-30 [&_svg]:size-5"
    >
      {children}
    </button>
  );
}
