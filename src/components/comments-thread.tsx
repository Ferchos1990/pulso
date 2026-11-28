"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import { formatDayLong } from "@/lib/logic/dates";
import { cn } from "@/lib/utils";

type Result = { ok: true } | { ok: false; error: string };

export type ThreadItem = {
  id: string;
  body: string;
  createdAt: string;
  author: string;
  mine: boolean;
};

/**
 * Conversación entre un cliente y uno de sus profesionales (la usan los dos lados).
 * `send` y `remove` son server actions ya ligadas a la conversación.
 */
export function CommentsThread({
  items,
  send,
  remove,
  canWrite,
  emptyText,
  placeholder,
}: {
  items: ThreadItem[];
  send: (input: unknown) => Promise<Result>;
  remove: (id: string) => Promise<Result>;
  canWrite: boolean;
  emptyText: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [toDelete, setToDelete] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      {items.length ? (
        <ol className="flex flex-col gap-2">
          {items.map((c) => (
            <li
              key={c.id}
              className={cn(
                "max-w-[92%] rounded-[18px] border px-3.5 py-2.5",
                c.mine ? "self-end border-gym/30 bg-gym/10" : "self-start border-line bg-surface",
              )}
            >
              <div className="text-sm font-semibold">
                {c.mine ? "Tú" : c.author} <span className="font-normal text-muted-foreground">· {formatDayLong(c.createdAt)}</span>
              </div>
              <p className="text-[15px] break-words whitespace-pre-wrap">{c.body}</p>
              {c.mine ? (
                <button
                  type="button"
                  className="min-h-11 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline"
                  onClick={() => setToDelete(c.id)}
                >
                  Borrar
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-[15px] text-muted-foreground">{emptyText}</p>
      )}

      {canWrite ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const r = await send({ body });
              if (!r.ok) return setError(r.error);
              setBody("");
              router.refresh();
            });
          }}
        >
          <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
            Nuevo comentario
            <textarea
              className="min-h-24 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink outline-none focus-visible:border-gym focus-visible:ring-3 focus-visible:ring-gym/25"
              value={body}
              maxLength={2000}
              placeholder={placeholder}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <FormMessage message={error} />
          <button
            type="submit"
            disabled={pending || !body.trim()}
            className="inline-flex h-12 items-center justify-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90 disabled:opacity-60"
          >
            {pending ? "Enviando…" : "Enviar"}
          </button>
        </form>
      ) : null}

      <ConfirmSheet
        open={toDelete !== null}
        title="¿Borrar este comentario?"
        description="Dejará de verse en la conversación."
        confirmLabel="Borrar"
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
