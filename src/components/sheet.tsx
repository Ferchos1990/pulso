"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Hoja inferior (bottom sheet) sobre <dialog> nativo: atrapa el foco, se cierra con Escape
 * o tocando fuera. Sustituye a confirm()/prompt() del navegador (bloqueados en la PWA).
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // useLayoutEffect: al navegar, Next oculta la página con <Activity> y ejecuta esta limpieza;
  // así nunca queda un diálogo modal abierto (que bloquearía la pantalla) en una página oculta.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    return () => {
      if (d.open) d.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[88dvh] w-full max-w-160 overflow-y-auto overscroll-contain",
        "rounded-t-[22px] border border-b-0 border-line bg-surface p-0 text-ink shadow-2xl",
        "backdrop:bg-black/45",
        className,
      )}
    >
      {open ? (
        <div className="px-4 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))]">
          <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
          <h2 id={titleId} className="mb-4 font-heading text-[26px] leading-tight font-bold">
            {title}
          </h2>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/** Confirmación dentro de la app (nunca confirm()). */
export function ConfirmSheet({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  pending = false,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}>
      {description ? <p className="mb-4 text-[15px] text-muted-foreground">{description}</p> : null}
      <div className="flex flex-col gap-2.5">
        <Button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          className="h-12 w-full rounded-xl bg-warn text-base font-semibold text-on-accent hover:bg-warn/90"
        >
          {pending ? "Un momento…" : confirmLabel}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={pending}
          className="h-12 w-full rounded-xl text-base"
        >
          Cancelar
        </Button>
      </div>
    </Sheet>
  );
}
