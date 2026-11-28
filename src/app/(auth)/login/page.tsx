import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { passwordRecoveryEnabled } from "@/lib/auth/features";
import { AuthTitle } from "../auth-title";
import { LoginForm } from "./login-form";
import { LoginNotice } from "./login-notice";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <>
      <AuthTitle title="Entrar" />
      {/* Lee ?aviso= de la URL: con Cache Components va dentro de Suspense. */}
      <Suspense fallback={null}>
        <LoginNotice />
      </Suspense>
      <LoginForm />
      {passwordRecoveryEnabled() ? (
        <Link href="/recuperar" className="mt-3 self-center py-3 text-[15px] underline underline-offset-4">
          ¿Has olvidado tu contraseña?
        </Link>
      ) : null}
      <p className="mt-8 text-center text-[15px]">
        ¿No tienes cuenta?{" "}
        <Link href="/registro" className="inline-block py-3 font-semibold underline underline-offset-4">
          Crear cuenta
        </Link>
      </p>
    </>
  );
}
