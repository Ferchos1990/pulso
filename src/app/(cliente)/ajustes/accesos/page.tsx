import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { formatDayLong } from "@/lib/logic/dates";
import { accessScopeLabel } from "@/lib/logic/linking";
import { BackLink } from "../../entrenar/_components/back-link";
import { Loading } from "../../entrenar/_components/loading";
import { getMyProfessionals } from "../profesionales/data";

export const metadata: Metadata = { title: "Accesos a mis datos" };

const LIMIT = 300;

export default function AccesosPage() {
  return (
    <>
      <BackLink href="/ajustes#profesionales" color="var(--ink)">
        Mis profesionales
      </BackLink>
      <PageHeader
        title="Accesos a mis datos"
        subtitle="Cada vez que un profesional abre un bloque de tus datos queda aquí (como mucho un registro cada 30 minutos por bloque)."
      />
      <Suspense fallback={<Loading />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  const { supabase, userId } = await requireUser();
  const [{ data: logs }, pros] = await Promise.all([
    supabase
      .from("access_logs")
      .select("id, pro_id, scope, created_at")
      .eq("client_id", userId)
      .order("created_at", { ascending: false })
      .limit(LIMIT),
    getMyProfessionals(supabase),
  ]);
  const names = new Map(pros.map((p) => [p.proId, p.name]));

  if (!logs?.length) {
    return (
      <p className="rounded-[18px] border border-line bg-surface p-4 text-[15px] text-muted-foreground">
        Ningún profesional ha abierto tus datos todavía.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
      {logs.map((l) => (
        <li key={l.id} className="px-4 py-3">
          <div className="font-semibold">
            {names.get(l.pro_id) ?? "Profesional"} · {accessScopeLabel(l.scope)}
          </div>
          <div className="text-sm text-muted-foreground">{formatDayLong(l.created_at)}</div>
        </li>
      ))}
    </ul>
  );
}
