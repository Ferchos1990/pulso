"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { DELETE_CONFIRMATION_WORD } from "@/lib/validation/auth";

export function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const canDelete = confirm === DELETE_CONFIRMATION_WORD && !pending;

  async function handleDelete(event: React.FormEvent) {
    event.preventDefault();
    if (!canDelete) return;
    setPending(true);
    setError(undefined);
    try {
      const res = await fetch("/api/cuenta/borrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No hemos podido borrar la cuenta. Inténtalo de nuevo.");
      }
      // La sesión ya no existe: vamos a /login sin dejar Ajustes en el historial.
      router.replace("/login?aviso=cuenta-borrada");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No hemos podido borrar la cuenta.");
      setPending(false);
    }
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-muted-foreground">
          Se borrarán para siempre tu cuenta y todos tus datos: entrenos, comidas, medidas y
          ajustes. No se puede deshacer.
        </p>
        <p className="text-[15px] text-muted-foreground">
          Si has trabajado con un profesional, sus notas privadas y las mediciones que te hizo en consulta son
          suyas y puede estar obligado a conservarlas: quedarán bloqueadas, solo para él y sin relación con tu
          cuenta.{" "}
          <a href="/legal/privacidad#conservacion" className="font-semibold underline underline-offset-2">
            Más información
          </a>
        </p>
        <Button
          type="button"
          variant="destructive"
          className="h-12 w-full rounded-xl text-base font-semibold"
          onClick={() => setOpen(true)}
        >
          Borrar mi cuenta
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleDelete} className="flex flex-col gap-3" noValidate>
      <p className="text-[15px]">
        Esta acción <strong>no se puede deshacer</strong>. Para confirmar, escribe{" "}
        <strong>{DELETE_CONFIRMATION_WORD}</strong>.
      </p>
      <Field
        name="confirm"
        label={`Escribe ${DELETE_CONFIRMATION_WORD}`}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        autoFocus
      />
      <FormMessage message={error} />
      <Button
        type="submit"
        variant="destructive"
        disabled={!canDelete}
        className="h-12 w-full rounded-xl text-base font-semibold"
      >
        {pending ? "Borrando…" : "Borrar definitivamente"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="h-12 w-full rounded-xl text-base"
        disabled={pending}
        onClick={() => {
          setOpen(false);
          setConfirm("");
          setError(undefined);
        }}
      >
        Cancelar
      </Button>
    </form>
  );
}
