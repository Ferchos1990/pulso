"use client";

import { useMemo, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MUSCLE_GROUP_LABEL, MUSCLE_GROUPS, type MuscleGroup } from "@/lib/validation/training";
import { createExercise } from "../actions";
import type { CatalogExercise } from "../data";
import { inputClass, labelClass } from "./ui";

/** Quita acentos y pasa a minúsculas para buscar ("jalon" encuentra "Jalón"). */
function norm(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Selector de ejercicios: buscador, grupos musculares y creación de ejercicios propios. */
export function ExercisePicker({
  open,
  onClose,
  onPick,
  catalog,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (exercise: CatalogExercise) => void;
  catalog: CatalogExercise[];
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MuscleGroup | "all">("all");
  const [created, setCreated] = useState<CatalogExercise[]>([]);
  const [newName, setNewName] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState<MuscleGroup | null>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const all = useMemo(() => [...created, ...catalog], [created, catalog]);
  const list = useMemo(() => {
    const q = norm(query.trim());
    return all.filter((e) => (group === "all" || e.muscleGroup === group) && norm(e.name).includes(q));
  }, [all, group, query]);

  function close() {
    setQuery("");
    setGroup("all");
    setNewName(null);
    setNewGroup(null);
    setError(undefined);
    onClose();
  }

  function pick(e: CatalogExercise) {
    onPick(e);
    close();
  }

  const nameValue = newName ?? query;
  const groupValue: MuscleGroup = newGroup ?? (group === "all" ? "chest" : group);

  function create() {
    setError(undefined);
    startTransition(async () => {
      const res = await createExercise({ name: nameValue, muscleGroup: groupValue });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCreated((c) => [res.exercise, ...c]);
      pick(res.exercise);
    });
  }

  return (
    <Sheet open={open} onClose={close} title="Elegir ejercicio">
      <label className="sr-only" htmlFor="exercise-search">
        Buscar ejercicio
      </label>
      <input
        id="exercise-search"
        type="search"
        className={inputClass}
        placeholder="Buscar ejercicio"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="-mx-4 my-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Grupo muscular">
        {(["all", ...MUSCLE_GROUPS] as const).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={group === g}
            onClick={() => setGroup(g)}
            className={cn(
              "h-11 shrink-0 rounded-full border border-line px-4 text-[15px] font-semibold",
              group === g ? "border-gym bg-gym text-on-accent" : "bg-surface-2 text-ink",
            )}
          >
            {g === "all" ? "Todos" : MUSCLE_GROUP_LABEL[g]}
          </button>
        ))}
      </div>

      <ul className="divide-y divide-line overflow-hidden rounded-[14px] border border-line">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => pick(e)}
              className="flex min-h-14 w-full flex-col items-start justify-center px-3.5 py-2 text-left hover:bg-surface-2"
            >
              <span className="font-semibold">{e.name}</span>
              <span className="text-sm text-muted-foreground">
                {MUSCLE_GROUP_LABEL[e.muscleGroup]}
                {e.custom ? " · tuyo" : ""}
              </span>
            </button>
          </li>
        ))}
        {list.length === 0 ? (
          <li className="px-3.5 py-4 text-muted-foreground">No hay ejercicios con ese nombre. Créalo abajo.</li>
        ) : null}
      </ul>

      <h3 className="mt-6 mb-3 font-heading text-xl font-bold">Crear ejercicio</h3>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className={labelClass}>
          Nombre
          <input
            className={inputClass}
            value={nameValue}
            maxLength={80}
            onChange={(e) => setNewName(e.target.value)}
          />
        </label>
        <label className={labelClass}>
          Grupo
          <select
            className={cn(inputClass, "w-auto")}
            value={groupValue}
            onChange={(e) => setNewGroup(e.target.value as MuscleGroup)}
          >
            {MUSCLE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {MUSCLE_GROUP_LABEL[g]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3">
        <FormMessage message={error} />
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={pending || !nameValue.trim()}
        onClick={create}
        className="mt-3 h-12 w-full rounded-xl text-base font-semibold"
      >
        {pending ? "Creando…" : "Crear y elegir"}
      </Button>
    </Sheet>
  );
}
