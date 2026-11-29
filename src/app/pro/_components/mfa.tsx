"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Field } from "@/components/form/field";
import { FormMessage } from "@/components/form/form-message";
import { SubmitButton } from "@/components/form/submit-button";
import { mfaCodeSchema } from "@/lib/validation/linking";
import { confirmTotpEnrollment, startTotpEnrollment, verifyTotp } from "../_lib/mfa-actions";

function codeError(code: string): string | undefined {
  const r = mfaCodeSchema.safeParse(code);
  return r.success ? undefined : r.error.issues[0]?.message;
}

function CodeField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field
      name="mfaCode"
      label="Código de 6 números"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={7}
      className="font-mono text-xl tracking-[0.3em]"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
    />
  );
}

type Enrollment = { factorId: string; qr: string; secret: string; uri: string };

/** Alta de la app de autenticación (TOTP de Supabase Auth, desde el servidor). */
export function MfaEnroll() {
  const router = useRouter();
  const started = useRef(false);
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  const start = useCallback(async () => {
    setError(undefined);
    try {
      const r = await startTotpEnrollment();
      if (r.ok) setEnrollment({ factorId: r.factorId, qr: r.qr, secret: r.secret, uri: r.uri });
      else setError(r.error);
    } catch {
      setError("No hemos podido conectar con el servidor. Revisa tu conexión y pulsa «Reintentar». (código: network)");
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollment) return;
    const fe = codeError(code);
    setFieldError(fe);
    setError(undefined);
    if (fe) return;
    setPending(true);
    const r = await confirmTotpEnrollment(enrollment.factorId, code).catch(() => ({
      ok: false as const,
      error: "No hemos podido conectar con el servidor. Inténtalo de nuevo. (código: network)",
      field: false,
    }));
    if (!r.ok) {
      setPending(false);
      if (r.field) setFieldError(r.error);
      else setError(r.error);
      return;
    }
    router.replace("/pro");
    router.refresh();
  }

  if (error && !enrollment)
    return (
      <div className="flex flex-col gap-3">
        <FormMessage message={error} />
        <button
          type="button"
          onClick={() => void start()}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-4 text-[15px] font-semibold"
        >
          Reintentar
        </button>
      </div>
    );
  if (!enrollment) return <p className="text-muted-foreground" role="status">Preparando…</p>;

  return (
    <form onSubmit={verify} className="flex flex-col gap-5" noValidate>
      <Step n={1} title="Instala una app de autenticación en tu móvil">
        Por ejemplo Google Authenticator, Microsoft Authenticator o la app Contraseñas del iPhone. Es gratis.
      </Step>
      <Step n={2} title="Añade Pulso a la app">
        <span className="block">Escanea este código QR con la app:</span>
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG en data: URL generado por Supabase */}
        <img
          src={enrollment.qr}
          alt="Código QR para añadir Pulso a tu app de autenticación"
          width={192}
          height={192}
          className="my-3 size-48 rounded-xl bg-white p-2"
        />
        <span className="block">
          Si estás en el mismo móvil,{" "}
          <a href={enrollment.uri} className="font-semibold underline">
            ábrelo directamente en la app
          </a>{" "}
          o copia esta clave y pégala en la app:
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-2">
          <code className="rounded-lg bg-surface-2 px-2 py-1 font-mono text-sm break-all">{enrollment.secret}</code>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-[15px] font-semibold"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(enrollment.secret);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Copiada" : "Copiar clave"}
          </button>
        </span>
      </Step>
      <Step n={3} title="Escribe el código que te muestra la app">
        Cambia cada 30 segundos.
      </Step>
      <CodeField value={code} onChange={setCode} error={fieldError} />
      <FormMessage message={error} />
      <SubmitButton pending={pending} pendingText="Comprobando…">
        Activar
      </SubmitButton>
    </form>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink font-semibold text-surface"
      >
        {n}
      </span>
      <div className="min-w-0 text-[15px]">
        <div className="font-semibold">{title}</div>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

/** Código de 6 dígitos cuando la sesión aún no tiene MFA verificada (aal1 → aal2). */
export function MfaVerify() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const fe = codeError(code);
    setFieldError(fe);
    setError(undefined);
    if (fe) return;
    setPending(true);
    const r = await verifyTotp(code).catch(() => ({
      ok: false as const,
      error: "No hemos podido conectar con el servidor. Inténtalo de nuevo. (código: network)",
      field: false,
    }));
    if (!r.ok) {
      setPending(false);
      if (r.field) setFieldError(r.error);
      else setError(r.error);
      return;
    }
    router.replace("/pro");
    router.refresh();
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
      <p className="text-[15px]">Abre tu app de autenticación y escribe el código de Pulso.</p>
      <CodeField value={code} onChange={setCode} error={fieldError} />
      <FormMessage message={error} />
      <SubmitButton pending={pending} pendingText="Comprobando…">
        Entrar
      </SubmitButton>
    </form>
  );
}
