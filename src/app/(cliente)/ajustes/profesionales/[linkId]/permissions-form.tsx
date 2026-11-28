"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ConfirmSheet } from "@/components/sheet";
import {
  PERMISSION_KEYS,
  PERMISSION_TEXTS,
  permissionChanges,
  type Permissions,
} from "@/lib/logic/linking";
import { endLink, saveLinkPermissions } from "../actions";

const primary =
  "inline-flex h-12 w-full items-center justify-center rounded-xl bg-ink px-4 text-base font-semibold text-surface hover:bg-ink/90 disabled:opacity-60";
const ghost =
  "inline-flex h-12 w-full items-center justify-center rounded-xl border border-line px-4 text-base font-semibold text-warn hover:bg-surface-2 disabled:opacity-60";

/** Pantalla de permisos (texto de docs/06). Interruptores apagados salvo que el cliente ya los activara. */
export function PermissionsForm({
  linkId,
  proName,
  initial,
  isNew,
}: {
  linkId: string;
  proName: string;
  initial: Permissions;
  isNew: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [perms, setPerms] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; ok: boolean }>();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [pending, start] = useTransition();
  const dirty = Object.keys(permissionChanges(saved, perms)).length > 0;

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(undefined);
    start(async () => {
      const r = await saveLinkPermissions(linkId, perms);
      if (!r.ok) {
        setMsg({ text: r.error, ok: false });
        return;
      }
      setSaved(perms);
      setMsg({ text: "Permisos guardados. Los cambios se aplican al momento.", ok: true });
      router.refresh();
    });
  }

  function end() {
    start(async () => {
      const r = await endLink(linkId);
      if (!r.ok) {
        setConfirmEnd(false);
        setMsg({ text: r.error, ok: false });
        return;
      }
      router.replace("/ajustes#profesionales");
      router.refresh();
    });
  }

  return (
    <>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-[15px]">
          Tú decides qué puede ver. Puedes cambiarlo o retirarlo cuando quieras en <em>Ajustes › Mis profesionales</em>,
          y verás cada vez que acceda a tus datos.
        </p>

        <fieldset className="overflow-hidden rounded-[18px] border border-line bg-surface">
          <legend className="sr-only">Permisos de {proName}</legend>
          <ul className="divide-y divide-line">
            {PERMISSION_KEYS.map((k) => {
              const t = PERMISSION_TEXTS[k];
              const id = `perm-${k}`;
              return (
                <li key={k}>
                  <label htmlFor={id} className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{t.label}</span>
                      {t.description ? (
                        <span className="block text-sm text-muted-foreground">{t.description}</span>
                      ) : null}
                    </span>
                    <input
                      id={id}
                      type="checkbox"
                      role="switch"
                      checked={perms[k]}
                      onChange={(e) => setPerms((p) => ({ ...p, [k]: e.target.checked }))}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden
                      className="relative h-8 w-13 shrink-0 rounded-full bg-muted-foreground transition-colors peer-checked:bg-food peer-focus-visible:ring-3 peer-focus-visible:ring-ink/30 after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-surface after:shadow after:transition-transform peer-checked:after:translate-x-5"
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <div className="text-sm text-muted-foreground">
          <p>
            Al activar estos permisos consientes expresamente que {proName} trate estos datos, algunos relativos a tu
            salud, para prestarte su servicio de entrenamiento o nutrición. {proName} es responsable de ese
            tratamiento; Pulso solo lo aloja por su cuenta.
          </p>
          <details className="mt-1">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ink">
              Más información
            </summary>
            <div className="flex flex-col gap-2 pb-2">
              <p>
                Cada permiso es independiente y está apagado hasta que tú lo activas. Si retiras un permiso,{" "}
                {proName} deja de ver ese bloque al momento; lo que ya vio antes no se puede “desver”.
              </p>
              <p>
                Guardamos un historial de cada permiso que das o retiras y un registro de cada vez que {proName} abre
                tus datos. Puedes consultarlos en <em>Ajustes › Mis profesionales</em>.
              </p>
              <p>
                Si terminas el vínculo conservas todos tus datos y las rutinas que te haya asignado.
              </p>
            </div>
          </details>
        </div>

        <FormMessage message={msg?.text} ok={msg?.ok} />
        <button type="submit" className={primary} disabled={pending || (!dirty && !isNew)}>
          {pending ? "Guardando…" : "Guardar permisos"}
        </button>
        {isNew ? (
          <Link href="/ajustes#profesionales" className="inline-flex min-h-11 items-center justify-center text-[15px] text-muted-foreground underline">
            Decidir más tarde (no compartirá nada)
          </Link>
        ) : null}
      </form>

      <section className="mt-8 rounded-[18px] border border-line bg-surface p-4" aria-labelledby="end-link">
        <h2 id="end-link" className="mb-2 font-heading text-[22px] font-bold">
          Terminar el vínculo
        </h2>
        <p className="mb-3 text-[15px] text-muted-foreground">
          {proName} dejará de ver tus datos y de poder asignarte nada al momento.
        </p>
        <button type="button" className={ghost} disabled={pending} onClick={() => setConfirmEnd(true)}>
          Terminar el vínculo
        </button>
      </section>

      <ConfirmSheet
        open={confirmEnd}
        title={`¿Terminar el vínculo con ${proName}?`}
        description="Dejará de ver tus datos al momento y se retirarán todos los permisos. Conservas todos tus datos y las rutinas que te haya asignado. Para volver a vincularos necesitarás un código nuevo."
        confirmLabel="Terminar el vínculo"
        pending={pending}
        onConfirm={end}
        onCancel={() => setConfirmEnd(false)}
      />
    </>
  );
}
