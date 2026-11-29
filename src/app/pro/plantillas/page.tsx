import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { getAssignedCounts, getTemplates } from "../_lib/routines";
import { ListSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Plantillas" };

export default function TemplatesPage() {
  return (
    <>
      <PageHeader title="Plantillas" subtitle="Rutinas base que puedes asignar a tus clientes." color="var(--gym)" />
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await connection();
  const { supabase, userId } = await requireProSession();
  const [templates, assigned] = await Promise.all([getTemplates(supabase, userId), getAssignedCounts(supabase, userId)]);
  return (
    <>
      <Link
        href="/pro/plantillas/nueva"
        className="mb-4 inline-flex h-12 items-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90"
      >
        Nueva plantilla
      </Link>
      {templates.length ? (
        <ul className="grid gap-2 md:grid-cols-2">
          {templates.map((t) => {
            const n = new Set(assigned.get(t.id) ?? []).size;
            return (
              <li key={t.id}>
                <Link href={`/pro/plantillas/${t.id}`} className="block rounded-[18px] border border-line bg-surface p-4 hover:bg-surface-2">
                  <b className="text-lg">{t.name}</b>
                  <span className="block text-sm text-muted-foreground">
                    {t.items.length} {t.items.length === 1 ? "ejercicio" : "ejercicios"} ·{" "}
                    {n ? `asignada a ${n} ${n === 1 ? "cliente" : "clientes"}` : "sin asignar"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-[18px] border border-line bg-surface p-4 text-[15px] text-muted-foreground">
          Aún no tienes plantillas. Crea una rutina base (por ejemplo, «Fullbody A») y asígnala a quien quieras: cada
          cliente recibe su propia copia, que puedes ajustar después.
        </p>
      )}
    </>
  );
}
