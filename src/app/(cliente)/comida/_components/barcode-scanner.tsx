"use client";

import { useEffect, useRef, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { ghostBtn, inputClass, labelClass, primaryBtn } from "./ui";

/**
 * Lector de códigos de barras con la cámara (tanda 4). Usa ZXing, que funciona en Safari de
 * iPhone (Safari no tiene BarcodeDetector). La imagen de la cámara se procesa solo en el
 * teléfono: no se envía ni se guarda. Si no hay cámara o no se da permiso, se puede escribir el
 * código a mano.
 */
export function BarcodeScanner({ onCode, onCancel, busy }: { onCode: (code: string) => void; onCancel: () => void; busy: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();
  const [manual, setManual] = useState("");
  const done = useRef(false);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Este navegador no deja usar la cámara. Escribe el código a mano.");
        return;
      }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
        if (cancelled || !video.current) return;
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          video.current,
          (result) => {
            if (!result || done.current) return;
            const text = result.getText().replace(/\D/g, "");
            if (!/^\d{8,14}$/.test(text)) return;
            done.current = true;
            controls.stop();
            navigator.vibrate?.(40);
            onCodeRef.current(text);
          },
        );
        if (cancelled) controls.stop();
        else stop = () => controls.stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Sin permiso para usar la cámara. Actívalo en Ajustes › Safari › Cámara, o escribe el código a mano."
            : "No hemos podido abrir la cámara. Escribe el código a mano.",
        );
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {error ? null : (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={video} className="aspect-[4/3] w-full object-cover" muted playsInline aria-label="Vista de la cámara" />
          <div aria-hidden className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-food/80" />
        </div>
      )}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {busy ? "Buscando el producto…" : "Apunta al código de barras del envase. La imagen no sale de tu teléfono."}
      </p>
      <FormMessage message={error} />
      <form
        className="flex items-end gap-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const code = manual.replace(/\D/g, "");
          if (!/^\d{8,14}$/.test(code)) return setError("El código tiene entre 8 y 14 números.");
          done.current = true;
          onCode(code);
        }}
      >
        <label className={`${labelClass} grow`}>
          O escribe el código
          <input className={inputClass} inputMode="numeric" autoComplete="off" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="8410000000000" />
        </label>
        <button type="submit" className={`${primaryBtn} px-4`} disabled={busy}>
          Buscar
        </button>
      </form>
      <button type="button" className={ghostBtn} onClick={onCancel} disabled={busy}>
        Volver
      </button>
    </div>
  );
}
