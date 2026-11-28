import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthTitle } from "../auth-title";
import { LoginForms } from "./login-forms";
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
      <LoginForms />
      <p className="mt-8 text-center text-[15px]">
        ¿No tienes cuenta?{" "}
        <Link href="/registro" className="inline-block py-3 font-semibold underline underline-offset-4">
          Crear cuenta
        </Link>
      </p>
    </>
  );
}
