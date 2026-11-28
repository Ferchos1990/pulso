/** Bloque que el cliente no comparte: no se piden datos ni se registra acceso. */
export function NotShared({ extra }: { extra?: React.ReactNode }) {
  return (
    <div className="rounded-[18px] border border-dashed border-line bg-surface p-5 text-center">
      <p className="font-heading text-[22px] font-bold">El cliente no comparte este bloque</p>
      <p className="mt-1 text-[15px] text-muted-foreground">
        Solo él puede activarlo desde su app, en Ajustes › Mis profesionales.
      </p>
      {extra}
    </div>
  );
}

export function AccessError() {
  return (
    <p className="rounded-xl border border-warn/40 bg-warn/10 px-3.5 py-3 text-[15px] text-warn" role="alert">
      No hemos podido abrir este bloque. Recarga la página o inténtalo más tarde.
    </p>
  );
}

export function TabLoading() {
  return (
    <p className="text-muted-foreground" role="status">
      Cargando…
    </p>
  );
}
