export function AuthTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-5">
      <h1 className="font-heading text-[32px] leading-tight font-bold">{title}</h1>
      {subtitle ? <p className="mt-1 text-[15px] text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}
