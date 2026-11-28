import type { Metadata } from "next";
import { AuthTitle } from "../auth-title";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function NuevaContrasenaPage() {
  return (
    <>
      <AuthTitle title="Nueva contraseña" subtitle="Elige una contraseña nueva para tu cuenta." />
      <NewPasswordForm />
    </>
  );
}
