import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { hasVerifiedTotp, requireProProfile } from "@/lib/auth/pro";
import { MfaVerify } from "../_components/mfa";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Código de seguridad" };

export default function VerificarPage() {
  return (
    <>
      <PageHeader title="Código de seguridad" subtitle="Para entrar en el modo profesional." />
      <div className="max-w-160 rounded-[18px] border border-line bg-surface p-4">
        <Suspense fallback={<BlockSkeleton />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

async function Content() {
  const { supabase, aal } = await requireProProfile();
  if (aal === "aal2") redirect("/pro");
  if (!(await hasVerifiedTotp(supabase))) redirect("/pro/seguridad");
  return <MfaVerify />;
}
