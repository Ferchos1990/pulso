import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { emailConfirmationEnabled } from "@/lib/auth/features";
import { AuthTitle } from "../auth-title";
import { ResendForm } from "./resend-form";
import { SentTo } from "./sent-to";

export const metadata: Metadata = { title: "Confirma tu email" };

export default function VerificaPage() {
  return (
    <>
      <AuthTitle title="Revisa tu email" />
      <div className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-4 text-[15px]">
        <p>
          Te hemos enviado un enlace de confirmación
          <Suspense fallback={null}>
            <SentTo />
          </Suspense>
          . Ábrelo para activar tu cuenta.
        </p>
        <p className="text-muted-foreground">
          Si no lo ves en unos minutos, mira en la carpeta de spam o correo no deseado.
        </p>
      </div>
      {emailConfirmationEnabled() ? (
        <Suspense fallback={null}>
          <ResendForm />
        </Suspense>
      ) : null}
      <Link href="/login" className="mt-6 self-center py-3 text-[15px] underline underline-offset-4">
        Volver a entrar
      </Link>
    </>
  );
}
