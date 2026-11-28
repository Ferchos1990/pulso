"use client";

import { useActionState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { initialFormState } from "@/lib/auth/form-state";
import { updateDisplayName } from "./actions";

export function NameForm({ initialName }: { initialName: string }) {
  const [state, action, pending] = useActionState(updateDisplayName, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <Field
        name="displayName"
        label="Nombre"
        autoComplete="given-name"
        required
        maxLength={60}
        defaultValue={state.values?.displayName ?? initialName}
        error={state.errors?.displayName}
      />
      <FormMessage message={state.message} ok={state.ok} />
      <SubmitButton pending={pending} pendingText="Guardando…">
        Guardar nombre
      </SubmitButton>
    </form>
  );
}
