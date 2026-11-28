import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { getProProfile } from "@/lib/auth/pro";
import { requireUser } from "@/lib/auth/session";
import { formatDayLong } from "@/lib/logic/dates";
import { BackLink } from "../../entrenar/_components/back-link";
import { Loading } from "../../entrenar/_components/loading";
import { ProForm } from "./pro-form";

export const metadata: Metadata = { title: "Modo profesional" };

export default function ProfesionalPage() {
  return (
    <>
      <BackLink href="/ajustes" color="var(--ink)">
        Ajustes
      </BackLink>
      <Suspense fallback={<Loading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { supabase, userId } = await requireUser();
  const profile = await getProProfile(supabase, userId);

  return (
    <>
      <PageHeader
        title={profile ? "Datos profesionales" : "Activar modo profesional"}
        subtitle={
          profile
            ? undefined
            : "Para entrenadores y dietistas-nutricionistas. Seguirás pudiendo usar Pulso para ti."
        }
      />
      {profile ? (
        <div className="mb-4 flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-4 text-[15px]">
          <p>
            Aceptaste el{" "}
            <Link href="/legal/contrato-encargo" className="font-semibold underline">
              contrato de encargo
            </Link>{" "}
            ({profile.dpa_version}) el {formatDayLong(profile.dpa_accepted_at)}.
          </p>
          <Link
            href="/pro"
            className="inline-flex h-12 items-center justify-center rounded-xl bg-ink px-4 text-base font-semibold text-surface"
          >
            Ir al modo profesional
          </Link>
        </div>
      ) : (
        <ol className="mb-4 list-decimal space-y-1 rounded-[18px] border border-line bg-surface p-4 pl-9 text-[15px]">
          <li>Rellena tus datos profesionales y acepta el contrato de encargo.</li>
          <li>Configura una app de autenticación (obligatorio para proteger los datos de tus clientes).</li>
          <li>Genera códigos de invitación para tus clientes.</li>
        </ol>
      )}
      <div className="rounded-[18px] border border-line bg-surface p-4">
        <ProForm
          isPro={Boolean(profile)}
          initial={{
            kind: profile?.kind ?? "",
            licenseNumber: profile?.license_number ?? "",
            qualifications: profile?.qualifications ?? "",
            businessName: profile?.business_name ?? "",
          }}
        />
      </div>
    </>
  );
}
