"use client";

import { useEffect, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { cn } from "@/lib/utils";
import { disableGoalPush, enableGoalPush, sendTestPush } from "../metas/actions";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/** Clave VAPID (base64url) → bytes para pushManager.subscribe. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Support = "checking" | "ok" | "unsupported" | "no-sw" | "not-configured";

async function registration(): Promise<ServiceWorkerRegistration | null> {
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

/**
 * Interruptor de las notificaciones push de metas (tanda 6). Apagado por defecto (CLAUDE.md
 * regla 9). Se activa por dispositivo: cada teléfono u ordenador pide su propio permiso.
 */
export function GoalPush({ serverOn }: { serverOn: boolean }) {
  const [support, setSupport] = useState<Support>("checking");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [pending, start] = useTransition();

  useEffect(() => {
    void (async () => {
      if (!PUBLIC_KEY) return setSupport("not-configured");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setSupport("unsupported");
      const reg = await registration();
      if (!reg) return setSupport("no-sw");
      const sub = await reg.pushManager.getSubscription();
      setEndpoint(sub?.endpoint ?? null);
      setDenied(Notification.permission === "denied");
      setSupport("ok");
    })().catch(() => setSupport("unsupported"));
  }, []);

  const on = !!endpoint && serverOn;

  function enable() {
    setError(undefined);
    setNotice(undefined);
    start(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setDenied(permission === "denied");
          return setError("No has dado permiso para las notificaciones. Puedes darlo en los ajustes del navegador o del iPhone.");
        }
        const reg = await registration();
        if (!reg) return setError("Abre Pulso desde la pantalla de inicio para activar las notificaciones.");
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }));
        const r = await enableGoalPush(sub.toJSON());
        if (!r.ok) return setError(r.error);
        setEndpoint(sub.endpoint);
        setNotice("Notificaciones activadas en este dispositivo.");
      } catch {
        setError("No se han podido activar. Inténtalo de nuevo.");
      }
    });
  }

  function disable() {
    setError(undefined);
    setNotice(undefined);
    start(async () => {
      try {
        const reg = await registration();
        const sub = await reg?.pushManager.getSubscription();
        await sub?.unsubscribe();
        const r = await disableGoalPush(sub?.endpoint ?? endpoint);
        if (!r.ok) return setError(r.error);
        setEndpoint(null);
        setNotice("Notificaciones desactivadas en este dispositivo.");
      } catch {
        setError("No se han podido desactivar. Inténtalo de nuevo.");
      }
    });
  }

  const help =
    support === "not-configured"
      ? "Las notificaciones aún no están disponibles."
      : support === "unsupported"
        ? "Este navegador no admite notificaciones. En iPhone, añade Pulso a la pantalla de inicio y ábrela desde el icono."
        : support === "no-sw"
          ? "Abre Pulso desde la pantalla de inicio (la app instalada) para activarlas."
          : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span id="goal-push-label" className="font-semibold">
          Avisarme al cumplir una meta
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="goal-push-label"
          disabled={pending || support !== "ok"}
          onClick={on ? disable : enable}
          className={cn(
            "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-line transition-colors disabled:opacity-50",
            on ? "bg-food" : "bg-surface-2",
          )}
        >
          <span className={cn("inline-block size-6 rounded-full bg-surface shadow transition-transform", on ? "translate-x-7" : "translate-x-1")} />
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        Recibirás una notificación cuando cumplas una meta o una semana o mes de una meta. En iPhone solo funcionan con Pulso
        añadida a la pantalla de inicio (iOS 16.4 o posterior): ábrela desde el icono y activa aquí el interruptor. El aviso no
        muestra valores (ni peso ni medidas): solo que has cumplido una meta.
      </p>
      {help ? <p className="rounded-xl bg-surface-2 p-3 text-sm">{help}</p> : null}
      {denied && !on ? (
        <p className="rounded-xl bg-surface-2 p-3 text-sm">
          Las notificaciones están bloqueadas para Pulso. Actívalas en Ajustes del iPhone › Notificaciones › Pulso (o en los ajustes del
          navegador) y vuelve aquí.
        </p>
      ) : null}
      <FormMessage message={error} />
      <FormMessage message={notice} ok />
      {on ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(undefined);
              const r = await sendTestPush();
              if (!r.ok) setError(r.error);
              else setNotice("Prueba enviada. Debería llegarte en unos segundos.");
            })
          }
          className="inline-flex h-12 items-center justify-center rounded-xl border border-line font-semibold hover:bg-surface-2 disabled:opacity-60"
        >
          Enviar una notificación de prueba
        </button>
      ) : null}
    </div>
  );
}
