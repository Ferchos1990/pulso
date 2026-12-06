"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { goalTitle, goalUnit, type Goal } from "@/lib/logic/goals";
import { parseDecimal } from "@/lib/logic/training";
import { NumField, numText } from "../../comida/_components/fields";
import { primaryBtn } from "../../comida/_components/ui";
import { copyGoals } from "../actions";

/** Copiar las metas de un año al siguiente, eligiendo cuáles y ajustando los valores. */
export function CopyGoalsForm({ goals, fromYear }: { goals: Goal[]; fromYear: number }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Record<string, boolean>>(() => Object.fromEntries(goals.map((g) => [g.id, true])));
  const [targets, setTargets] = useState<Record<string, string>>(() => Object.fromEntries(goals.map((g) => [g.id, numText(g.target)])));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const count = goals.filter((g) => picked[g.id]).length;

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const r = await copyGoals({
            fromYear,
            items: goals.filter((g) => picked[g.id]).map((g) => ({ id: g.id, target: parseDecimal(targets[g.id]) })),
          });
          if (!r.ok) return setError(r.error);
          router.push(`/metas?anio=${r.year}`);
        });
      }}
    >
      <ul className="flex flex-col gap-2">
        {goals.map((g) => (
          <li key={g.id} className="rounded-xl border border-line p-3">
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input
                type="checkbox"
                className="size-5 accent-[var(--food)]"
                checked={!!picked[g.id]}
                onChange={(e) => setPicked((p) => ({ ...p, [g.id]: e.target.checked }))}
              />
              {goalTitle(g)}
            </label>
            {picked[g.id] && g.kind !== "free" ? (
              <div className="mt-2">
                <NumField
                  label={`Objetivo para ${fromYear + 1} (${goalUnit(g)})`}
                  value={targets[g.id] ?? ""}
                  onChange={(v) => setTargets((t) => ({ ...t, [g.id]: v }))}
                  integer={g.kind === "frequency"}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <FormMessage message={error} />
      <button type="submit" className={primaryBtn} disabled={pending || !count}>
        {pending ? "Copiando…" : `Copiar ${count} ${count === 1 ? "meta" : "metas"} a ${fromYear + 1}`}
      </button>
    </form>
  );
}
