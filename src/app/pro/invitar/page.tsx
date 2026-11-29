import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { invitationStatus } from "@/lib/logic/linking";
import { InvitationList, NewInvitation, type InvitationRow } from "./invitations";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Invitar clientes" };

export default function InvitarPage() {
  return (
    <>
      <PageHeader
        title="Invitar clientes"
        subtitle="Cada código sirve para una persona y caduca en 14 días. Al usarlo, tu cliente decide qué comparte contigo: al principio no verás nada."
      />
      <Suspense fallback={<BlockSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { supabase, userId } = await requireProSession();
  const [{ data: me }, { data: invitations }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", userId).single(),
    supabase
      .from("invitations")
      .select("id, code, note, expires_at, used_at, used_by, created_at")
      .eq("pro_id", userId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  // Nombres de quien usó el código: solo visibles mientras el vínculo siga activo (is_linked).
  const usedBy = [...new Set((invitations ?? []).map((i) => i.used_by).filter((v): v is string => Boolean(v)))];
  const { data: clients } = usedBy.length
    ? await supabase.from("profiles").select("id, display_name").in("id", usedBy)
    : { data: [] };
  const names = new Map((clients ?? []).map((c) => [c.id, c.display_name]));

  const now = new Date();
  const rows: InvitationRow[] = (invitations ?? []).map((i) => ({
    id: i.id,
    code: i.code,
    note: i.note,
    expiresAt: i.expires_at,
    usedAt: i.used_at,
    usedByName: i.used_by ? (names.get(i.used_by) ?? null) : null,
    status: invitationStatus(i, now),
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
      <section className="rounded-[18px] border border-line bg-surface p-4" aria-labelledby="nueva">
        <h2 id="nueva" className="mb-3 font-heading text-[22px] font-bold">
          Nuevo código
        </h2>
        <NewInvitation proName={me?.display_name ?? "Tu profesional"} />
      </section>
      <section className="rounded-[18px] border border-line bg-surface p-4" aria-labelledby="lista">
        <h2 id="lista" className="mb-3 font-heading text-[22px] font-bold">
          Tus invitaciones
        </h2>
        <InvitationList rows={rows} proName={me?.display_name ?? "Tu profesional"} />
      </section>
    </div>
  );
}
