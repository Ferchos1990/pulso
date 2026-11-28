import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { passwordRecoveryEnabled } from "@/lib/auth/features";
import { AuthTitle } from "../auth-title";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function NuevaContrasenaPage() {
  // Desactivada hasta tener emails con dominio propio (AUTH_PASSWORD_RECOVERY=on).
  if (!passwordRecoveryEnabled()) notFound();
  return (
    <>
      <AuthTitle title="Nueva contraseña" subtitle="Elige una contraseña nueva para tu cuenta." />
      <NewPasswordForm />
    </>
  );
}
