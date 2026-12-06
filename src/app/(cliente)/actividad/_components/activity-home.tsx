"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SPORTS, sportOf, type SportId } from "@/lib/logic/activity";
import { Sheet } from "@/components/sheet";
import { cn } from "@/lib/utils";
import { GpsCheck } from "./gps-check";
import { ManualActivitySheet } from "./manual-activity";
import {
  loadTrack,
  newTrackDraft,
  saveTrack,
  useTrackInProgress,
} from "./track-store";
import { chipClass, ghostBtn, panelClass, primaryBtn } from "./ui";

/** Elegir deporte, empezar con GPS o registrar a mano (también de un día pasado). */
export function ActivityHome({
  userId,
  registerDate,
}: {
  userId: string;
  registerDate: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [sport, setSport] = useState<SportId>("run");
  const [manual, setManual] = useState<{ date?: string } | null>(() =>
    registerDate ? { date: registerDate } : null,
  );
  const [seenDate, setSeenDate] = useState(registerDate);
  if (registerDate !== seenDate) {
    setSeenDate(registerDate);
    if (registerDate) setManual({ date: registerDate });
  }
  const live = useTrackInProgress(userId);
  /** Aviso breve antes de empezar a grabar con GPS. */
  const [notice, setNotice] = useState(false);

  // Desde el calendario de Hoy: /actividad?registrar=2026-11-20
  useEffect(() => {
    if (registerDate) router.replace(pathname, { scroll: false });
  }, [registerDate, pathname, router]);

  return (
    <div className="flex flex-col gap-3">
      {live ? (
        <Link
          href="/actividad/grabar"
          className="flex min-h-16 flex-col justify-center rounded-[18px] bg-move px-4 py-3 text-on-accent"
        >
          <b className="text-lg">Tienes una actividad en curso</b>
          <span className="text-[15px] opacity-90">
            {sportOf(live).name} · Pulsa para volver
          </span>
        </Link>
      ) : null}
      <section
        aria-label="Nueva actividad"
        className={cn(panelClass, "flex flex-col gap-3")}
      >
        <h2 className="font-heading text-xl font-bold">Nueva actividad</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Deporte">
          {SPORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={sport === s.id}
              className={chipClass}
              onClick={() => setSport(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={cn(primaryBtn, "grow")}
            onClick={() => {
              // Si ya hay una grabación en curso, se vuelve a ella sin repetir el aviso.
              if (live) router.push("/actividad/grabar");
              else setNotice(true);
            }}
          >
            {live ? "Volver a la grabación" : "Empezar con GPS"}
          </button>
          <button type="button" className={ghostBtn} onClick={() => setManual({})}>
            Sin GPS
          </button>
        </div>
        <div className="border-t border-line pt-2">
          <GpsCheck />
          <p className="text-sm text-muted-foreground">
            ¿Sin recorrido? Pulsa «Sin GPS» para anotar la duración y, si quieres, la distancia.
          </p>
          <Link
            href="/actividad/importar"
            className="mt-1 inline-flex min-h-11 items-center font-semibold text-move underline-offset-4 hover:underline"
          >
            Importar recorrido (GPX o TCX)
          </Link>
        </div>
      </section>
      <Sheet open={notice} onClose={() => setNotice(false)} title="Antes de empezar">
        <p className="mb-4 text-[17px]">
          Mantén Pulso abierto y la pantalla encendida mientras grabas; si bloqueas el iPhone se
          pausa el GPS.
        </p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            className={primaryBtn}
            onClick={() => {
              setNotice(false);
              if (!loadTrack(userId)) saveTrack(userId, newTrackDraft(sport));
              router.push("/actividad/grabar");
            }}
          >
            Empezar a grabar
          </button>
          <button type="button" className={ghostBtn} onClick={() => setNotice(false)}>
            Cancelar
          </button>
        </div>
      </Sheet>
      <ManualActivitySheet
        open={manual !== null}
        onClose={() => setManual(null)}
        defaultSport={sport}
        defaultDate={manual?.date}
      />
    </div>
  );
}
