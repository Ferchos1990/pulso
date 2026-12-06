import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  color,
  action,
}: {
  title: string;
  subtitle?: string;
  /** Color de la sección, p. ej. "var(--gym)". */
  color?: string;
  /** Botón o enlace a la derecha del título (p. ej. «Alimentos» en Comida). */
  action?: ReactNode;
}) {
  if (action) {
    return (
      <div className="mt-2 mb-5 flex items-start justify-between gap-3">
        <PageHeader title={title} subtitle={subtitle} color={color} />
        <div className="shrink-0 pt-1">{action}</div>
      </div>
    );
  }
  return (
    <header className="mt-2 mb-5">
      <h1
        className="font-heading text-[44px] leading-[0.95] font-bold tracking-[-0.01em]"
        style={color ? { color } : undefined}
      >
        {title}
      </h1>
      {subtitle ? <p className="mt-1 text-[15px] text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}
