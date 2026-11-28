import type { Metadata } from "next";
import Link from "next/link";
import { AuthTitle } from "../auth-title";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegistroPage() {
  return (
    <>
      <AuthTitle title="Crear cuenta" subtitle="Te enviaremos un email para confirmar tu dirección." />
      <SignUpForm />
      <p className="mt-8 text-center text-[15px]">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="inline-block py-3 font-semibold underline underline-offset-4">
          Entrar
        </Link>
      </p>
    </>
  );
}
