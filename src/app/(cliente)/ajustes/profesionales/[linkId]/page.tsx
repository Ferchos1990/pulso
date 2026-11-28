import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { formatDayLong } from "@/lib/logic/dates";
import { proKindLabel } from "@/lib/logic/linking";
import { BackLink } from "../../../entrenar/_components/back-link";
import { Loading } from "../../../entrenar/_components/loading";
import { getMyProfessionals } from "../data";
import { PermissionsForm } from "./permissions-form";

export const metadata: Metadata = { title: "Permisos" };

export default function PermisosPage({ params, searchParams }: PageProps<"/ajustes/profesionales/[linkId]">) {
  return (
    <>
      <BackLink href="/ajustes#profesionales" color="var(--ink)">
        Mis profesionales
      </BackLink>
      <Suspense fallback={<Loading />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ linkId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ linkId }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(linkId)) notFound();
  const { supabase } = await requireUser();
  const pro = (await getMyProfessionals(supabase)).find((p) => p.linkId === linkId);
  if (!pro) notFound();
  const isNew = sp.nuevo === "1";

  const details = [
    proKindLabel(pro.kind),
    pro.businessName,
    pro.licenseNumber ? `Nº de colegiado: ${pro.licenseNumber}` : null,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title={isNew && pro.active ? `${pro.name} quiere hacerte seguimiento en Pulso` : pro.name}
        subtitle={details.join(" · ")}
      />
      {pro.qualifications ? (
        <p className="-mt-3 mb-4 text-[15px] text-muted-foreground">Cualificación declarada: {pro.qualifications}</p>
      ) : null}

      {pro.active ? (
        <PermissionsForm linkId={pro.linkId} proName={pro.name} initial={pro.permissions} isNew={isNew} />
      ) : (
        <div className="rounded-[18px] border border-line bg-surface p-4 text-[15px]">
          Este vínculo terminó{pro.revokedAt ? ` el ${formatDayLong(pro.revokedAt)}` : ""}. {pro.name} ya no puede ver
          tus datos. Si quieres volver a trabajar juntos, pídele un código nuevo.
        </div>
      )}
    </>
  );
}
