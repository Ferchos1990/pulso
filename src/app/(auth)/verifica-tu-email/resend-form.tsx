"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { initialFormState } from "@/lib/auth/form-state";
import { resendConfirmation } from "../actions";

export function ResendForm() {
  const email = useSearchParams().get("email") ?? "";
  const [state, action, pending] = useActionState(resendConfirmation, initialFormState);
  return (
    <form action={action} className="mt-6 flex flex-col gap-4" noValidate>
      <h2 className="font-heading text-[22px] font-bold">¿No te ha llegado?</h2>
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email ?? email}
        error={state.errors?.email}
      />
      <SubmitButton pending={pending} pendingText="Enviando…">
        Reenviar el enlace
      </SubmitButton>
    </form>
  );
}
