import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { passwordRecoveryEnabled } from "@/lib/auth/features";
import Link from "next/link";
import { AuthTitle } from "../auth-title";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RecuperarPage() {
  // Desactivada hasta tener emails con dominio propio (AUTH_PASSWORD_RECOVERY=on).
  if (!passwordRecoveryEnabled()) notFound();
  return (
    <>
      <AuthTitle
        title="Recuperar contraseña"
        subtitle="Escribe tu email y te enviaremos un enlace para crear una contraseña nueva."
      />
      <ResetRequestForm />
      <Link href="/login" className="mt-6 self-center py-3 text-[15px] underline underline-offset-4">
        Volver a entrar
      </Link>
    </>
  );
}
