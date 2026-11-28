"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { assignTemplate } from "../../_lib/actions";

type ClientOption = { id: string; name: string; allowed: boolean; already: boolean };

/** Elegir clientes y asignarles la plantilla (solo los que lo permiten). */
export function AssignToClients({ templateId, clients }: { templateId: string; clients: ClientOption[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [pending, start] = useTransition();

  if (!clients.length) {
    return <p className="text-[15px] text-muted-foreground">Aún no tienes clientes vinculados.</p>;
  }

  function toggle(id: string) {
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(undefined);
        start(async () => {
          const r = await assignTemplate({ templateId, clientIds: [...picked] });
          if (!r.ok) return setMsg({ text: r.error, ok: false });
          setPicked(new Set());
          setMsg({
            text:
              `Asignada a ${r.assigned} ${r.assigned === 1 ? "cliente" : "clientes"}.` +
              (r.skipped ? ` ${r.skipped} no lo permite${r.skipped === 1 ? "" : "n"}.` : ""),
            ok: r.assigned > 0,
          });
          router.refresh();
        });
      }}
    >
      <fieldset className="flex flex-col">
        <legend className="sr-only">Clientes</legend>
        {clients.map((c) => (
          <label
            key={c.id}
            className="flex min-h-12 items-center gap-3 border-b border-line py-1.5 text-[15px] last:border-b-0 has-disabled:opacity-60"
          >
            <input
              type="checkbox"
              className="size-5 accent-[var(--gym)]"
              disabled={!c.allowed}
              checked={picked.has(c.id)}
              onChange={() => toggle(c.id)}
            />
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold break-words">{c.name}</span>
              <span className="text-sm text-muted-foreground">
                {!c.allowed ? "No te permite asignarle rutinas" : c.already ? "Ya tiene una copia" : "Puede recibirla"}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <FormMessage message={msg?.text} ok={msg?.ok} />
      <button
        type="submit"
        disabled={pending || picked.size === 0}
        className="inline-flex h-12 items-center justify-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90 disabled:opacity-60"
      >
        {pending ? "Asignando…" : picked.size ? `Asignar a ${picked.size}` : "Elige clientes"}
      </button>
    </form>
  );
}
