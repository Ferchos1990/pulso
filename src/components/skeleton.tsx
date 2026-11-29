import { cn } from "@/lib/utils";

/*
 * Esqueletos de carga: la forma de la pantalla aparece al instante mientras llegan los datos,
 * en vez de una pantalla en blanco o un «Cargando…». `data-skeleton` lo usan los tests de
 * velocidad para saber cuándo ha llegado el contenido real.
 */

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block rounded-lg bg-surface-2 motion-safe:animate-pulse", className)} />;
}

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[18px] border border-line bg-surface p-4", className)}>{children}</div>;
}

/** Contenedor accesible: anuncia «Cargando» a los lectores de pantalla una sola vez. */
function Shell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-label="Cargando" data-skeleton className={cn("flex flex-col gap-3", className)}>
      {children}
    </div>
  );
}

/** Tarjeta grande (resumen del día) + lista de tarjetas: Hoy, Comida, Cuerpo, Informes. */
export function ScreenSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <Shell>
      <Panel>
        <Skeleton className="h-10 w-28" />
        <Skeleton className="mt-2 h-4 w-40" />
        <Skeleton className="mt-4 h-2.5 w-full" />
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </Panel>
      {Array.from({ length: cards }, (_, i) => (
        <Panel key={i}>
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-3/4" />
        </Panel>
      ))}
    </Shell>
  );
}

/** Lista de filas (rutinas, historial, actividades, ajustes). */
export function ListSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <Shell className={className}>
      {Array.from({ length: rows }, (_, i) => (
        <Panel key={i} className="flex items-center gap-3">
          <Skeleton className="size-11 shrink-0 rounded-xl" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        </Panel>
      ))}
    </Shell>
  );
}

/** Bloque de formulario pequeño (secciones de Ajustes, MFA). */
export function BlockSkeleton() {
  return (
    <Shell>
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-11 w-full rounded-xl" />
      <Skeleton className="h-11 w-1/2 rounded-xl" />
    </Shell>
  );
}
