"use client";

import { Copy, Share2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { ConfirmSheet } from "@/components/sheet";
import { formatDayShort } from "@/lib/logic/dates";
import { formatInviteCode, invitationMessage, type InvitationStatus } from "@/lib/logic/linking";
import { cn } from "@/lib/utils";
import { createInvitation, deleteInvitation } from "./actions";

export type InvitationRow = {
  id: string;
  code: string;
  note: string | null;
  expiresAt: string;
  usedAt: string | null;
  usedByName: string | null;
  status: InvitationStatus;
};

const iconBtn =
  "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-[15px] font-semibold hover:bg-surface-2 disabled:opacity-60";

const noopSubscribe = () => () => {};

/** Copiar y compartir (WhatsApp, email… con la hoja nativa si el navegador la tiene). */
function ShareButtons({ code, proName }: { code: string; proName: string }) {
  const [copied, setCopied] = useState(false);
  // En el servidor no hay navigator: false hasta hidratar, sin desajustes.
  const canShare = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={iconBtn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        }}
      >
        <Copy className="size-4" aria-hidden />
        <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
        <span className="sr-only"> el código {code}</span>
      </button>
      {canShare ? (
        <button
          type="button"
          className={iconBtn}
          onClick={() => {
            navigator
              .share({ title: "Invitación a Pulso", text: invitationMessage(proName, code, window.location.origin) })
              .catch(() => undefined); // cancelado por el usuario
          }}
        >
          <Share2 className="size-4" aria-hidden />
          Compartir<span className="sr-only"> el código {code}</span>
        </button>
      ) : null}
    </div>
  );
}

export function NewInvitation({ proName }: { proName: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [code, setCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setError(undefined);
          start(async () => {
            const r = await createInvitation(note);
            if (!r.ok) {
              setError(r.error);
              return;
            }
            setCode(r.data.code);
            setNote("");
            router.refresh();
          });
        }}
      >
        <Field
          name="note"
          label="Para quién es (opcional)"
          hint="Solo lo ves tú, para recordar a quién se lo diste."
          maxLength={80}
          autoComplete="off"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <FormMessage message={error} />
        <SubmitButton pending={pending} pendingText="Generando…">
          Generar código
        </SubmitButton>
      </form>

      {code ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-gym/40 bg-gym/10 p-4" role="status">
          <span className="text-[15px]">Código nuevo:</span>
          <span className="num font-mono text-[32px] leading-none font-bold tracking-[0.15em]" aria-label={code.split("").join(" ")}>
            {formatInviteCode(code)}
          </span>
          <ShareButtons code={code} proName={proName} />
        </div>
      ) : null}
    </div>
  );
}

const STATUS: Record<InvitationStatus, { label: string; className: string }> = {
  pending: { label: "Pendiente", className: "bg-gym/15 text-ink" },
  used: { label: "Usada", className: "bg-food/15 text-ink" },
  expired: { label: "Caducada", className: "bg-surface-2 text-muted-foreground" },
};

export function InvitationList({ rows, proName }: { rows: InvitationRow[]; proName: string }) {
  const router = useRouter();
  const [toDelete, setToDelete] = useState<InvitationRow>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (!rows.length) {
    return <p className="text-[15px] text-muted-foreground">Aún no has generado ningún código.</p>;
  }

  return (
    <>
      <FormMessage message={error} />
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num font-mono text-lg font-bold tracking-[0.1em]">{formatInviteCode(r.code)}</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-semibold", STATUS[r.status].className)}>
                {STATUS[r.status].label}
              </span>
            </div>
            <div className="text-sm text-muted-foreground">
              {[
                r.note,
                r.status === "used"
                  ? `Usada${r.usedByName ? ` por ${r.usedByName}` : ""}${r.usedAt ? ` el ${formatDayShort(r.usedAt)}` : ""}`
                  : r.status === "pending"
                    ? `Caduca el ${formatDayShort(r.expiresAt)}`
                    : `Caducó el ${formatDayShort(r.expiresAt)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
            <div className="flex flex-wrap gap-2">
              {r.status === "pending" ? <ShareButtons code={r.code} proName={proName} /> : null}
              <button type="button" className={iconBtn} disabled={pending} onClick={() => setToDelete(r)}>
                <Trash2 className="size-4" aria-hidden />
                Borrar<span className="sr-only"> el código {r.code}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmSheet
        open={Boolean(toDelete)}
        title="¿Borrar esta invitación?"
        description={
          toDelete?.status === "pending"
            ? "El código dejará de funcionar. Si ya lo enviaste, tu cliente no podrá usarlo."
            : "Se quitará de tu lista. Si ya se usó, el vínculo con tu cliente no cambia."
        }
        confirmLabel="Borrar"
        pending={pending}
        onCancel={() => setToDelete(undefined)}
        onConfirm={() => {
          const id = toDelete?.id;
          if (!id) return;
          setError(undefined);
          start(async () => {
            const r = await deleteInvitation(id);
            setToDelete(undefined);
            if (!r.ok) setError(r.error);
            router.refresh();
          });
        }}
      />
    </>
  );
}
