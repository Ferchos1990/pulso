import type { Metadata } from "next";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = { title: "Sin conexión" };

// Página estática que el service worker guarda para mostrarla cuando no hay red.
// No contiene ningún dato del usuario.
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-110 flex-col justify-center px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <p className="font-heading text-[56px] leading-none font-bold">Pulso</p>
      <h1 className="mt-6 font-heading text-[32px] leading-tight font-bold">Sin conexión</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Pulso necesita internet para leer y guardar tus datos. Por privacidad, no guardamos tus entrenos, comidas ni
        medidas en este dispositivo. Comprueba tu conexión y vuelve a intentarlo.
      </p>
      <RetryButton />
    </main>
  );
}
