import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { formatDayLong } from "@/lib/logic/dates";
import { consentEventLabel } from "@/lib/logic/linking";
import { BackLink } from "../../entrenar/_components/back-link";
import { Loading } from "../../entrenar/_components/loading";
import { getMyProfessionals } from "../profesionales/data";

export const metadata: Metadata = { title: "Historial de consentimiento" };

const LIMIT = 500;

export default function ConsentimientoPage() {
  return (
    <>
      <BackLink href="/ajustes#profesionales" color="var(--ink)">
        Mis profesionales
      </BackLink>
      <PageHeader
        title="Historial de consentimiento"
        subtitle="Cada permiso que has dado o retirado a tus profesionales, con su fecha."
      />
      <Suspense fallback={<Loading />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  const { supabase, userId } = await requireUser();
  const [{ data: events }, pros] = await Promise.all([
    supabase
      .from("consent_events")
      .select("id, link_id, permission, granted, created_at")
      .eq("client_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(LIMIT),
    getMyProfessionals(supabase),
  ]);
  const names = new Map(pros.map((p) => [p.linkId, p.name]));

  if (!events?.length) {
    return (
      <p className="rounded-[18px] border border-line bg-surface p-4 text-[15px] text-muted-foreground">
        Todavía no has dado ni retirado ningún permiso.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
      {events.map((e) => (
        <li key={e.id} className="px-4 py-3">
          <div className="font-semibold">{names.get(e.link_id) ?? "Profesional"}</div>
          <div className={e.granted ? "text-[15px]" : "text-[15px] text-warn"}>
            {consentEventLabel(e.permission, e.granted)}
          </div>
          <div className="text-sm text-muted-foreground">{formatDayLong(e.created_at)}</div>
        </li>
      ))}
    </ul>
  );
}
