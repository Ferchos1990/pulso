"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { initialFormState } from "@/lib/auth/form-state";
import { PRO_KINDS, PRO_KIND_LABELS } from "@/lib/logic/linking";
import { saveProProfile } from "./actions";

export type ProFormInitial = {
  kind: string;
  licenseNumber: string;
  qualifications: string;
  businessName: string;
};

export function ProForm({ initial, isPro }: { initial: ProFormInitial; isPro: boolean }) {
  const [state, action, pending] = useActionState(saveProProfile, initialFormState);
  const v = { ...initial, ...state.values };
  const e = state.errors ?? {};

  return (
    // key: tras un error, React restablece el formulario; así se rellenan los valores enviados.
    <form key={JSON.stringify(state.values ?? {})} action={action} className="flex flex-col gap-4" noValidate>
      <fieldset className="flex flex-col gap-1.5" aria-describedby={e.kind ? "kind-error" : undefined}>
        <legend className="mb-1.5 text-[15px] font-semibold">¿A qué te dedicas?</legend>
        {PRO_KINDS.map((k) => (
          <label key={k} className="flex min-h-11 items-center gap-3 text-base">
            <input type="radio" name="kind" value={k} defaultChecked={v.kind === k} className="size-5 accent-ink" />
            {PRO_KIND_LABELS[k]}
          </label>
        ))}
        {e.kind ? (
          <p id="kind-error" className="text-sm font-medium text-warn">
            {e.kind}
          </p>
        ) : null}
      </fieldset>

      <Field
        name="licenseNumber"
        label="Nº de colegiado (opcional)"
        hint="Si eres dietista-nutricionista colegiado/a."
        maxLength={40}
        autoComplete="off"
        defaultValue={v.licenseNumber}
        error={e.licenseNumber}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="field-qualifications" className="text-[15px] font-semibold">
          Cualificación
        </label>
        <textarea
          id="field-qualifications"
          name="qualifications"
          rows={3}
          maxLength={500}
          required
          defaultValue={v.qualifications}
          aria-invalid={e.qualifications ? true : undefined}
          aria-describedby={`qualifications-hint${e.qualifications ? " qualifications-error" : ""}`}
          className="rounded-xl border border-line bg-surface px-3.5 py-3 text-base text-ink outline-none focus-visible:border-ink focus-visible:ring-3 focus-visible:ring-ink/20 aria-invalid:border-warn"
        />
        <p id="qualifications-hint" className="text-sm text-muted-foreground">
          Titulación, certificaciones (p. ej. ISAK nivel 1)… La verán tus clientes.
        </p>
        {e.qualifications ? (
          <p id="qualifications-error" className="text-sm font-medium text-warn">
            {e.qualifications}
          </p>
        ) : null}
      </div>

      <Field
        name="businessName"
        label="Nombre comercial (opcional)"
        maxLength={120}
        autoComplete="organization"
        defaultValue={v.businessName}
        error={e.businessName}
      />

      {isPro ? null : (
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2 p-3.5">
          <p className="text-[15px]">
            Para usar Pulso con tus clientes debes aceptar el{" "}
            <Link href="/legal/contrato-encargo" target="_blank" className="font-semibold underline">
              Contrato de encargo del tratamiento
            </Link>{" "}
            (v1). En él Pulso se compromete a tratar los datos de tus clientes solo siguiendo tus instrucciones,
            con medidas de seguridad, confidencialidad y en la UE.
          </p>
          <Checkbox name="declareQualification" error={e.declareQualification}>
            Declaro que tengo la cualificación necesaria para mi actividad y que soy responsable de mis pautas.
          </Checkbox>
          <Checkbox name="acceptDpa" error={e.acceptDpa}>
            He leído y acepto el contrato de encargo.
          </Checkbox>
        </div>
      )}

      <FormMessage message={state.message} ok={state.ok} />
      <SubmitButton pending={pending} pendingText="Guardando…">
        {isPro ? "Guardar datos profesionales" : "Activar y configurar la seguridad"}
      </SubmitButton>
    </form>
  );
}

function Checkbox({ name, error, children }: { name: string; error?: string; children: React.ReactNode }) {
  const errorId = error ? `${name}-error` : undefined;
  return (
    <div>
      {/* Apagada por defecto (CLAUDE.md, regla 9). */}
      <label className="flex min-h-11 items-start gap-3 text-[15px]">
        <input
          type="checkbox"
          name={name}
          className="mt-0.5 size-6 shrink-0 accent-ink"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
        />
        <span>{children}</span>
      </label>
      {error ? (
        <p id={errorId} className="mt-1 text-sm font-medium text-warn">
          {error}
        </p>
      ) : null}
    </div>
  );
}
