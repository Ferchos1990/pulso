"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveWorkout } from "@/app/(cliente)/entrenar/actions";
import { loadPending, removePending, usePending } from "@/app/(cliente)/entrenar/_components/pending-store";

/**
 * Sube sola los entrenos terminados sin conexión: al abrir la app, al volver la conexión y al
 * volver a la pantalla. Mientras quede alguno, muestra un aviso discreto «Pendiente de
 * sincronizar» encima de la barra de pestañas.
 */
export function PendingSync({ userId }: { userId: string }) {
  const router = useRouter();
  const pending = usePending(userId);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef(false);

  const sync = useCallback(async () => {
    if (running.current || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
    const list = loadPending(userId);
    if (!list.length) return;
    running.current = true;
    setBusy(true);
    let synced = 0;
    try {
      for (const p of list) {
        try {
          const r = await saveWorkout(p.payload);
          if (r.ok) {
            removePending(userId, p.ref);
            synced++;
            setProblem(null);
          } else {
            // El servidor lo rechaza (p. ej. datos no válidos): se queda guardado y se avisa.
            setProblem(r.error);
          }
        } catch {
          break; // sin red otra vez: se reintenta más tarde
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
      if (synced) router.refresh();
    }
  }, [router, userId]);

  useEffect(() => {
    const kick = () => void sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") kick();
    };
    kick();
    window.addEventListener("online", kick);
    document.addEventListener("visibilitychange", onVisible);
    const id = window.setInterval(kick, 60_000);
    return () => {
      window.removeEventListener("online", kick);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(id);
    };
  }, [sync]);

  if (!pending.length) return null;
  const n = pending.length;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
      <button
        type="button"
        onClick={() => void sync()}
        disabled={busy}
        aria-live="polite"
        className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold shadow-sm"
        title={problem ?? "Se subirá solo al volver la conexión. Toca para intentarlo ahora."}
      >
        {busy ? <RefreshCw aria-hidden className="size-4 animate-spin" /> : <CloudOff aria-hidden className="size-4 text-gym" />}
        Pendiente de sincronizar · {n} {n === 1 ? "entreno" : "entrenos"}
      </button>
    </div>
  );
}
