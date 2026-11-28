import { Suspense } from "react";
import { BackLink } from "@/app/(cliente)/entrenar/_components/back-link";
import { formatDayLong } from "@/lib/logic/dates";
import { PERMISSION_KEYS, PERMISSION_TEXTS } from "@/lib/logic/linking";
import { requireProClient } from "../../_lib/data";
import { ClientTabs } from "./_components/client-tabs";

/** Ficha del cliente: nombre, permisos que ha dado y pestañas. Los datos los carga cada pestaña. */
export default function ClientLayout({ children, params }: LayoutProps<"/pro/clientes/[id]">) {
  return (
    <>
      <BackLink href="/pro" color="var(--ink)">
        Clientes
      </BackLink>
      <Suspense fallback={<div className="h-40" aria-hidden />}>
        <Header params={params} />
      </Suspense>
      <div className="pt-4">{children}</div>
    </>
  );
}

async function Header({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { client } = await requireProClient(id);
  const granted = PERMISSION_KEYS.filter((k) => client.perms[k]);
  return (
    <>
      <header className="mt-2 mb-3">
        <h1 className="font-heading text-[40px] leading-[0.95] font-bold tracking-[-0.01em] break-words">{client.name}</h1>
        <p className="mt-1 text-[15px] text-muted-foreground">Cliente desde el {formatDayLong(client.since)}</p>
      </header>
      <section aria-label="Permisos que te ha dado">
        {granted.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {granted.map((k) => (
              <li key={k} className="rounded-full bg-surface-2 px-2.5 py-1 text-sm font-semibold">
                {PERMISSION_TEXTS[k].label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted-foreground">
            Aún no comparte ningún bloque contigo. Puede activarlos desde Ajustes › Mis profesionales.
          </p>
        )}
      </section>
      <ClientTabs clientId={client.clientId} />
    </>
  );
}
