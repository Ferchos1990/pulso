"use client";

import { useActionState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { initialFormState } from "@/lib/auth/form-state";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation/auth";
import { updatePassword } from "../actions";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="password"
        label="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
        error={state.errors?.password}
      />
      <Field
        name="confirm"
        label="Repite la contraseña"
        type="password"
        autoComplete="new-password"
        required
        error={state.errors?.confirm}
      />
      <SubmitButton pending={pending} pendingText="Guardando…">
        Guardar contraseña
      </SubmitButton>
    </form>
  );
}
