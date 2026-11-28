"use client";

import Link from "next/link";
import { sportOf } from "@/lib/logic/activity";
import { formatFixed } from "@/lib/logic/training";
import { useTrackInProgress } from "../../actividad/_components/track-store";
import { useDraft } from "../../entrenar/_components/draft-store";

const tile = "flex min-h-20 flex-col justify-center rounded-[18px] px-4 py-3 text-lg font-bold text-on-accent";

/** Accesos rápidos (como «Empezar» en v1): muestra si hay un entreno o actividad en curso. */
export function QuickActions({ userId, lastWeight }: { userId: string; lastWeight: number | null }) {
  const workout = useDraft(userId);
  const track = useTrackInProgress(userId);
  return (
    <div className="grid grid-cols-2 gap-2">
      <Link href={workout ? "/entrenar/sesion" : "/entrenar"} className={tile} style={{ background: "var(--gym)" }}>
        {workout ? "Seguir entreno" : "Entrenar"}
        <small className="text-sm font-medium opacity-90">{workout ? workout.name : "Rutinas y series"}</small>
      </Link>
      <Link href={track ? "/actividad/grabar" : "/actividad"} className={tile} style={{ background: "var(--move)" }}>
        {track ? "Actividad en curso" : "Salir a moverse"}
        <small className="text-sm font-medium opacity-90">{track ? sportOf(track).name : "Correr, remo, bici…"}</small>
      </Link>
      <Link href="/comida" className={tile} style={{ background: "var(--food)" }}>
        Añadir comida
        <small className="text-sm font-medium opacity-90">Alimentos y calorías</small>
      </Link>
      <Link href="/cuerpo?registrar=peso" className={tile} style={{ background: "var(--body)" }}>
        Registrar peso
        <small className="text-sm font-medium opacity-90">{lastWeight ? `Último: ${formatFixed(lastWeight, 1)} kg` : "Peso y medidas"}</small>
      </Link>
    </div>
  );
}
