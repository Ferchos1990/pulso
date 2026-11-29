"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet, Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { madridToday } from "@/lib/logic/dates";
import { buildDraft, type DraftPast } from "@/lib/logic/session";
import { cn } from "@/lib/utils";
import type { RoutineView } from "../data";
import { clearDraft, saveDraft, useDraft } from "./draft-store";
import { ghostBtn, inputClass, labelClass, panelClass, primaryBtn } from "./ui";

/** Rutinas, inicio de sesiones (en directo, libre o pasada) y aviso de entreno en curso. */
export function TrainingHome({
  userId,
  routines,
  pastDate = null,
}: {
  userId: string;
  routines: RoutineView[];
  /** Día que llega del calendario de Hoy: abre «Registrar entreno pasado» con esa fecha. */
  pastDate?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const draft = useDraft(userId);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [pastOpen, setPastOpen] = useState(pastDate !== null);
  const [past, setPast] = useState<DraftPast>(() => ({ date: pastDate ?? madridToday(), time: "18:00", minutes: "60" }));
  const [seenPast, setSeenPast] = useState(pastDate);
  if (pastDate !== seenPast) {
    setSeenPast(pastDate);
    if (pastDate) {
      setPast((p) => ({ ...p, date: pastDate }));
      setPastOpen(true);
    }
  }
  useEffect(() => {
    if (pastDate) router.replace(pathname, { scroll: false });
  }, [pastDate, pathname, router]);
  const [replace, setReplace] = useState<null | (() => void)>(null);
  // La sesión se precarga para que «Empezar» la abra sin esperar al servidor.
  useEffect(() => {
    router.prefetch("/entrenar/sesion");
  }, [router]);

  function start(routine: RoutineView | null, pastData?: DraftPast) {
    const go = () => {
      setError(undefined);
      startTransition(() => {
        // La sesión empieza al momento, sin esperar al servidor: la referencia «Anterior»
        // se pide desde la propia sesión en segundo plano (pendingLast).
        const items = routine?.items ?? [];
        const draft = buildDraft({
          name: routine?.name ?? "Entreno libre",
          routineId: routine?.id ?? null,
          items,
          lastSets: {},
          past: pastData,
        });
        const ids = [...new Set(items.map((i) => i.exerciseId))];
        saveDraft(userId, ids.length ? { ...draft, pendingLast: ids } : draft);
        router.push("/entrenar/sesion");
      });
    };
    if (draft) setReplace(() => go);
    else go();
  }

  return (
    <div className="flex flex-col gap-3">
      {draft ? (
        <Link
          href="/entrenar/sesion"
          className="flex min-h-16 flex-col justify-center rounded-[18px] bg-gym px-4 py-3 text-on-accent"
        >
          <b className="text-lg">{draft.editId ? "Estás editando un entreno" : "Tienes un entreno en curso"}</b>
          <span className="text-[15px] opacity-90">{draft.name} · Pulsa para continuar</span>
        </Link>
      ) : null}

      <h2 className="mt-2 font-heading text-2xl font-bold">Rutinas</h2>
      {routines.length === 0 ? (
        <p className={cn(panelClass, "text-muted-foreground")}>
          Aún no tienes rutinas. Crea la primera con «Nueva rutina» o entrena libre.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {routines.map((r) => (
            <li key={r.id} className={panelClass}>
              <div className="text-[19px] font-bold">{r.name}</div>
              {r.assignedBy ? (
                <span className="mt-1 inline-block rounded-full bg-gym/12 px-2.5 py-0.5 text-sm font-semibold text-gym">
                  De {r.assignedBy}
                </span>
              ) : null}
              <p className="mt-1 text-sm text-muted-foreground">
                {r.items.map((i) => i.name).join(", ") || "Sin ejercicios"}
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  className={cn(primaryBtn, "grow")}
                  disabled={pending}
                  onClick={() => start(r)}
                >
                  Empezar
                </Button>
                <Button asChild variant="outline" className={ghostBtn}>
                  <Link href={`/entrenar/rutina/${r.id}`}>{r.editable ? "Editar" : "Ver"}</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <FormMessage message={error} />

      <div className="mt-1 grid grid-cols-2 gap-2">
        <Button asChild variant="outline" className={ghostBtn}>
          <Link href="/entrenar/rutina/nueva">Nueva rutina</Link>
        </Button>
        <Button type="button" variant="outline" className={ghostBtn} disabled={pending} onClick={() => start(null)}>
          Entreno libre
        </Button>
      </div>
      <Button type="button" variant="outline" className={cn(ghostBtn, "w-full")} onClick={() => setPastOpen(true)}>
        Registrar entreno pasado
      </Button>

      <Sheet open={pastOpen} onClose={() => setPastOpen(false)} title="Registrar entreno pasado">
        <div className="grid grid-cols-[1.4fr_1fr_0.9fr] gap-2">
          <label className={labelClass}>
            Fecha
            <input
              type="date"
              className={cn(inputClass, "px-2")}
              max={madridToday()}
              value={past.date}
              onChange={(e) => setPast((p) => ({ ...p, date: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Hora
            <input
              type="time"
              className={cn(inputClass, "px-2")}
              value={past.time}
              onChange={(e) => setPast((p) => ({ ...p, time: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Minutos
            <input
              inputMode="numeric"
              className={inputClass}
              value={past.minutes}
              onChange={(e) => setPast((p) => ({ ...p, minutes: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
            />
          </label>
        </div>
        <p className="mt-4 mb-2 text-[15px] text-muted-foreground">Elige qué entrenaste:</p>
        <ul className="divide-y divide-line overflow-hidden rounded-[14px] border border-line">
          {[...routines, null].map((r) => (
            <li key={r?.id ?? "libre"}>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setPastOpen(false);
                  start(r, past);
                }}
                className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-surface-2"
              >
                <span aria-hidden className={cn("size-2.5 rounded-full", r ? "bg-gym" : "bg-muted-foreground")} />
                <span className="flex flex-col">
                  <span className="font-semibold">{r ? r.name : "Entreno libre"}</span>
                  <span className="text-sm text-muted-foreground">
                    {r ? `${r.items.length} ejercicios` : "Añades los ejercicios tú"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <ConfirmSheet
        open={replace !== null}
        title="Ya tienes un entreno en curso"
        description="Si empiezas otro, se descartará el que tienes a medias."
        confirmLabel="Descartar y empezar"
        onCancel={() => setReplace(null)}
        onConfirm={() => {
          const go = replace;
          setReplace(null);
          clearDraft(userId);
          go?.();
        }}
      />
    </div>
  );
}
