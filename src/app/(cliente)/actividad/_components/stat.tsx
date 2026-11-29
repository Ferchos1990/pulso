import { cn } from "@/lib/utils";

/** Cifra destacada de Actividad (km, tiempo, ritmo), igual en el detalle y en la grabación. */
export function Stat({
  value,
  label,
  big = false,
  className,
}: {
  value: string;
  label: string;
  big?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse rounded-[18px] border border-line bg-surface p-3 text-center",
        className,
      )}
    >
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "font-heading leading-none font-bold tabular-nums",
          big ? "text-6xl" : "text-3xl",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
