"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GPS_ON_WEB, SPORTS, sportOf, type SportId } from "@/lib/logic/activity";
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
        {GPS_ON_WEB ? (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                className={cn(primaryBtn, "grow")}
                onClick={() => {
                  // Si ya hay una grabación en curso, se vuelve a ella.
                  if (!loadTrack(userId)) saveTrack(userId, newTrackDraft(sport));
                  router.push("/actividad/grabar");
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
                Mantén la app abierta con la pantalla encendida mientras grabas: el
                iPhone pausa el GPS de las webs con la pantalla bloqueada.
              </p>
            </div>
          </>
        ) : (
          <>
            <button type="button" className={primaryBtn} onClick={() => setManual({})}>
              Registrar {sportOf(sport).name.toLowerCase()}
            </button>
            <p className="text-sm text-muted-foreground">
              Anota la duración y, si quieres, la distancia. La grabación del recorrido con GPS llegará con la app
              para iPhone.
            </p>
          </>
        )}
      </section>
      <ManualActivitySheet
        open={manual !== null}
        onClose={() => setManual(null)}
        defaultSport={sport}
        defaultDate={manual?.date}
      />
    </div>
  );
}
