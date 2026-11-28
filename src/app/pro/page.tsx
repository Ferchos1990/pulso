import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { proKindLabel } from "@/lib/logic/linking";

export const metadata: Metadata = { title: "Modo profesional" };

export default function ProHomePage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const { supabase, userId, profile } = await requireProSession();
  const { count } = await supabase
    .from("client_links")
    .select("id", { count: "exact", head: true })
    .eq("pro_id", userId)
    .eq("status", "active");

  return (
    <>
      <PageHeader
        title="Panel profesional"
        subtitle={[proKindLabel(profile.kind), profile.business_name].filter(Boolean).join(" · ")}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Card href="/pro/invitar" title="Invitar clientes">
          Genera un código y envíaselo por WhatsApp o email. Caduca en 14 días.
        </Card>
        <Card href="/ajustes/profesional" title="Datos profesionales">
          Tipo, nº de colegiado, cualificación y contrato de encargo.
        </Card>
      </div>
      <section className="mt-4 rounded-[18px] border border-line bg-surface p-4" aria-labelledby="clientes">
        <h2 id="clientes" className="font-heading text-[22px] font-bold">
          Clientes
        </h2>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {count
            ? `Tienes ${count} ${count === 1 ? "cliente vinculado" : "clientes vinculados"}.`
            : "Aún no tienes clientes vinculados."}{" "}
          El seguimiento de cada cliente llega muy pronto. Solo verás lo que cada cliente decida compartir contigo.
        </p>
      </section>
    </>
  );
}

function Card({ href, title, children }: { href: string; title: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-[18px] border border-line bg-surface p-4 hover:bg-surface-2"
    >
      <div className="min-w-0 flex-1">
        <div className="font-heading text-[22px] font-bold">{title}</div>
        <div className="text-[15px] text-muted-foreground">{children}</div>
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
