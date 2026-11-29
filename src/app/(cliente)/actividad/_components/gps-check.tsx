"use client";

import { useState } from "react";

/** «Comprobar el GPS»: pide una ubicación y explica cómo activarla si está bloqueada (como en v1). */
export function GpsCheck() {
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  function check() {
    if (!("geolocation" in navigator)) {
      setMsg({ text: "Este navegador no da acceso al GPS.", ok: false });
      return;
    }
    setMsg({
      text: "Pidiendo tu ubicación… acepta el permiso si aparece.",
      ok: true,
    });
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setMsg({
          text: `GPS activo, con precisión de ±${Math.round(p.coords.accuracy)} m. Ya puedes grabar.`,
          ok: true,
        }),
      (e) =>
        setMsg({
          ok: false,
          text:
            e.code === 1
              ? "La ubicación está bloqueada. En el iPhone ve a Ajustes › Privacidad y seguridad › Localización, actívala y en «Sitios web de Safari» elige «Al usar la app». Después vuelve a pulsar «Comprobar el GPS»."
              : e.code === 3
                ? "No llega señal. Sal al exterior y vuelve a probar."
                : "No se pudo obtener la ubicación. Sal al exterior y vuelve a probar.",
        }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={check}
        className="min-h-11 font-semibold text-move underline-offset-4 hover:underline"
      >
        Comprobar el GPS
      </button>
      <p
        aria-live="polite"
        className="text-[15px] empty:hidden"
        style={{
          color: msg ? (msg.ok ? "var(--food)" : "var(--warn)") : undefined,
        }}
      >
        {msg?.text}
      </p>
    </div>
  );
}
