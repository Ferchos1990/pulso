"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Sheet } from "@/components/sheet";
import { assignTemplate } from "../../../_lib/actions";

const btn = "inline-flex h-11 items-center justify-center rounded-xl border border-line px-4 font-semibold hover:bg-surface-2 disabled:opacity-60";

/** Asignar una de mis plantillas a este cliente (se copia en una rutina nueva). */
export function AssignTemplateButton({ clientId, templates }: { clientId: string; templates: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(templates[0]?.id ?? "");
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" className={btn} onClick={() => setOpen(true)}>
        Asignar plantilla
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Asignar plantilla">
        {templates.length ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setMsg(undefined);
              start(async () => {
                const r = await assignTemplate({ templateId: pick, clientIds: [clientId] });
                if (!r.ok) return setMsg({ text: r.error, ok: false });
                if (!r.assigned) return setMsg({ text: "El cliente no te permite asignarle rutinas.", ok: false });
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
              Plantilla
              <select
                className="h-12 rounded-xl border border-line bg-surface px-3 text-base text-ink outline-none focus-visible:border-gym focus-visible:ring-3 focus-visible:ring-gym/25"
                value={pick}
                onChange={(e) => setPick(e.target.value)}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm text-muted-foreground">
              Se crea una copia para este cliente. Después puedes editarla sin cambiar la plantilla.
            </p>
            <FormMessage message={msg?.text} ok={msg?.ok} />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-12 items-center justify-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90 disabled:opacity-60"
            >
              {pending ? "Asignando…" : "Asignar"}
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[15px] text-muted-foreground">Aún no tienes plantillas de rutinas.</p>
            <Link href="/pro/plantillas/nueva" className={btn}>
              Crear una plantilla
            </Link>
          </div>
        )}
      </Sheet>
    </>
  );
}
