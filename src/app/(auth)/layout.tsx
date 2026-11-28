export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-110 flex-col px-4 pt-[calc(40px+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))]">
      <p className="font-heading text-[56px] leading-none font-bold tracking-[-0.01em]">Pulso</p>
      <p className="mt-1 mb-8 text-[15px] text-muted-foreground">
        Entrenamiento y nutrición, con o sin tu profesional.
      </p>
      {children}
    </main>
  );
}
