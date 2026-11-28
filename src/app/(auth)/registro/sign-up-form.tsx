"use client";

import Link from "next/link";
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
  const termsError = state.errors?.terms;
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
      <div className="flex flex-col gap-1.5">
        {/* Desmarcada por defecto. Aceptar las condiciones NO es el consentimiento para datos de salud
            (art. 9 RGPD), que se da por separado (docs/06). */}
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[15px]">
          <input
            type="checkbox"
            name="terms"
            required
            aria-invalid={termsError ? true : undefined}
            aria-describedby={termsError ? "terms-error" : undefined}
            className="mt-0.5 size-6 shrink-0 accent-ink"
          />
          <span>
            He leído y acepto las{" "}
            <Link href="/legal/condiciones" target="_blank" className="font-semibold underline underline-offset-2">
              Condiciones de uso
            </Link>{" "}
            y la{" "}
            <Link href="/legal/privacidad" target="_blank" className="font-semibold underline underline-offset-2">
              Política de privacidad
            </Link>
            .
          </span>
        </label>
        {termsError ? (
          <p id="terms-error" className="text-sm font-medium text-warn">
            {termsError}
          </p>
        ) : null}
      </div>
      <SubmitButton pending={pending} pendingText="Creando cuenta…">
        Crear cuenta
      </SubmitButton>
    </form>
  );
}
