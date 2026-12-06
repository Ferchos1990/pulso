"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { seg: "resumen", label: "Resumen", color: "var(--ink)" },
  { seg: "entrenamiento", label: "Entrenamiento", color: "var(--gym)" },
  { seg: "nutricion", label: "Nutrición", color: "var(--food)" },
  { seg: "cuerpo", label: "Cuerpo", color: "var(--body)" },
  { seg: "actividad", label: "Actividad", color: "var(--move)" },
  { seg: "metas", label: "Metas", color: "var(--ink)" },
  { seg: "notas", label: "Notas privadas", color: "var(--ink)" },
  { seg: "comentarios", label: "Comentarios", color: "var(--ink)" },
] as const;

/**
 * Pestañas de la ficha. Sin prefetch: abrir una pestaña de datos registra un acceso en el
 * historial del cliente, así que solo se carga cuando el profesional la abre de verdad.
 */
export function ClientTabs({ clientId }: { clientId: string }) {
  const segment = useSelectedLayoutSegment();
  const active = segment === "rutinas" ? "entrenamiento" : segment;
  return (
    <nav aria-label="Bloques del cliente" className="-mx-4 mt-4 overflow-x-auto border-b border-line px-4">
      <ul className="flex gap-1">
        {TABS.map((t) => {
          const on = active === t.seg;
          return (
            <li key={t.seg}>
              <Link
                href={`/pro/clientes/${clientId}/${t.seg}`}
                prefetch={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-12 items-center border-b-[3px] px-3 text-[15px] font-semibold whitespace-nowrap",
                  on ? "" : "border-transparent text-muted-foreground hover:text-ink",
                )}
                style={on ? { borderColor: t.color, color: t.color } : undefined}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
