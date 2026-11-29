import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { hasVerifiedTotp, requireProProfile } from "@/lib/auth/pro";
import { MfaEnroll } from "../_components/mfa";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Seguridad del modo profesional" };

export default function SeguridadPage() {
  return (
    <>
      <PageHeader
        title="Protege los datos de tus clientes"
        subtitle="Para entrar en el modo profesional, además de tu contraseña te pediremos un código de una app de autenticación. Es obligatorio."
      />
      <div className="max-w-160 rounded-[18px] border border-line bg-surface p-4">
        <Suspense fallback={<BlockSkeleton />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

async function Content() {
  const { supabase } = await requireProProfile();
  // Ya configurada: solo falta el código de esta sesión.
  if (await hasVerifiedTotp(supabase)) redirect("/pro/verificar");
  return <MfaEnroll />;
}
