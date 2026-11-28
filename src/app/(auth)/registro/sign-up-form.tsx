"use client";

import { useActionState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { initialFormState } from "@/lib/auth/form-state";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation/auth";
import { signUp } from "../actions";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initialFormState);
  const adultError = state.errors?.adult;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="displayName"
        label="Nombre"
        autoComplete="given-name"
        required
        maxLength={60}
        defaultValue={state.values?.displayName}
        error={state.errors?.displayName}
      />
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
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
        error={state.errors?.password}
      />
      <div className="flex flex-col gap-1.5">
        {/* Desmarcada por defecto (CLAUDE.md, regla 9). */}
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[15px]">
          <input
            type="checkbox"
            name="adult"
            required
            aria-invalid={adultError ? true : undefined}
            aria-describedby={adultError ? "adult-error" : undefined}
            className="mt-0.5 size-6 shrink-0 accent-ink"
          />
          <span>Confirmo que soy mayor de 18 años.</span>
        </label>
        {adultError ? (
          <p id="adult-error" className="text-sm font-medium text-warn">
            {adultError}
          </p>
        ) : null}
      </div>
      <SubmitButton pending={pending} pendingText="Creando cuenta…">
        Crear cuenta
      </SubmitButton>
    </form>
  );
}
