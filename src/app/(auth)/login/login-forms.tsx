"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { initialFormState } from "@/lib/auth/form-state";
import { cn } from "@/lib/utils";
import { sendMagicLink, signIn } from "../actions";

type Mode = "password" | "magic";

export function LoginForms() {
  const [mode, setMode] = useState<Mode>("password");
  return (
    <>
      <div role="tablist" aria-label="Forma de entrar" className="mb-5 grid grid-cols-2 rounded-xl bg-surface-2 p-1">
        {(
          [
            ["password", "Con contraseña"],
            ["magic", "Con enlace por email"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              "min-h-11 rounded-lg px-2 text-[15px] font-semibold text-muted-foreground",
              mode === value && "bg-surface text-ink shadow-sm",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "password" ? <PasswordForm /> : <MagicLinkForm />}
    </>
  );
}

function PasswordForm() {
  const [state, action, pending] = useActionState(signIn, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.errors?.email}
      />
      <Field
        name="password"
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        required
        error={state.errors?.password}
      />
      <SubmitButton pending={pending} pendingText="Entrando…">
        Entrar
      </SubmitButton>
      <Link href="/recuperar" className="self-center py-3 text-[15px] underline underline-offset-4">
        ¿Has olvidado tu contraseña?
      </Link>
    </form>
  );
}

function MagicLinkForm() {
  const [state, action, pending] = useActionState(sendMagicLink, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <p className="text-[15px] text-muted-foreground">
        Te enviamos un enlace para entrar sin contraseña. Solo funciona si ya tienes cuenta.
      </p>
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.errors?.email}
      />
      <SubmitButton pending={pending} pendingText="Enviando…">
        Enviarme el enlace
      </SubmitButton>
    </form>
  );
}
