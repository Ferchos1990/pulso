"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import { formatDayLong } from "@/lib/logic/dates";

type Result = { ok: true } | { ok: false; error: string };
type Note = { id: string; body: string; createdAt: string; updatedAt: string };

const area =
  "min-h-28 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink outline-none focus-visible:border-gym focus-visible:ring-3 focus-visible:ring-gym/25";
const primary =
  "inline-flex h-12 items-center justify-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90 disabled:opacity-60";
const ghost = "inline-flex h-11 items-center justify-center rounded-xl border border-line px-3 font-semibold hover:bg-surface-2 disabled:opacity-60";

/** Notas privadas del profesional sobre el cliente. */
export function NotesList({
  notes,
  save,
  remove,
}: {
  notes: Note[];
  save: (input: unknown) => Promise<Result>;
  remove: (id: string) => Promise<Result>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function submit(id: string | null, body: string, after: () => void) {
    setError(undefined);
    start(async () => {
      const r = await save({ id, body });
      if (!r.ok) return setError(r.error);
      after();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(null, draft, () => setDraft(""));
        }}
      >
        <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
          Nueva nota
          <textarea className={area} value={draft} maxLength={4000} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <FormMessage message={error} />
        <button type="submit" className={primary} disabled={pending || !draft.trim()}>
          {pending ? "Guardando…" : "Guardar nota"}
        </button>
      </form>

      {notes.length ? (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-[18px] border border-line bg-surface p-4">
              <div className="text-sm text-muted-foreground">
                {formatDayLong(n.createdAt)}
                {n.updatedAt.slice(0, 16) !== n.createdAt.slice(0, 16) ? " · editada" : ""}
              </div>
              {editing?.id === n.id ? (
                <form
                  className="mt-2 flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit(n.id, editing.body, () => setEditing(null));
                  }}
                >
                  <label className="sr-only" htmlFor={`note-${n.id}`}>
                    Editar nota
                  </label>
                  <textarea
                    id={`note-${n.id}`}
                    className={area}
                    value={editing.body}
                    maxLength={4000}
                    onChange={(e) => setEditing({ id: n.id, body: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <button type="submit" className={primary} disabled={pending || !editing.body.trim()}>
                      Guardar
                    </button>
                    <button type="button" className={ghost} onClick={() => setEditing(null)}>
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="mt-1 text-[15px] break-words whitespace-pre-wrap">{n.body}</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className={ghost} onClick={() => setEditing({ id: n.id, body: n.body })}>
                      Editar
                    </button>
                    <button type="button" className={`${ghost} text-warn`} onClick={() => setToDelete(n.id)}>
                      Borrar
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-[15px] text-muted-foreground">
          Aún no tienes notas sobre este cliente.
        </p>
      )}

      <ConfirmSheet
        open={toDelete !== null}
        title="¿Borrar la nota?"
        description="No se puede deshacer."
        confirmLabel="Borrar nota"
        pending={pending}
        onCancel={() => setToDelete(null)}
        onConfirm={() =>
          start(async () => {
            const r = await remove(toDelete!);
            setToDelete(null);
            if (!r.ok) return setError(r.error);
            router.refresh();
          })
        }
      />
    </div>
  );
}
