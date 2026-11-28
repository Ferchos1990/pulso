export function PageHeader({
  title,
  subtitle,
  color,
}: {
  title: string;
  subtitle?: string;
  /** Color de la sección, p. ej. "var(--gym)". */
  color?: string;
}) {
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
