"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/form/field";
import { SubmitButton } from "@/components/form/submit-button";
import { acceptInvitation } from "./actions";

/** Campo para el código de invitación; al aceptarlo lleva a la pantalla de permisos. */
export function InviteCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const r = await acceptInvitation(code);
          if (!r.ok) {
            setError(r.error);
            return;
          }
          router.push(`/ajustes/profesionales/${r.data.linkId}?nuevo=1`);
        });
      }}
    >
      <Field
        name="inviteCode"
        label="Código de invitación"
        hint="Te lo da tu entrenador/a o dietista-nutricionista. Tiene 8 caracteres."
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        className="font-mono tracking-[0.2em] uppercase"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        error={error}
      />
      <SubmitButton pending={pending} pendingText="Comprobando…">
        Vincular
      </SubmitButton>
    </form>
  );
}
